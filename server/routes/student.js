// routes/studentFees.js
// Select fee type -> initialize Paystack -> verify -> save to payment history.

const express = require("express");
const crypto = require("crypto");
const mongoose = require("mongoose");
const Result = require("../database/result");
const Student = require("../database/student");
const Fee = require("../database/paymentHistory");
const FeeStructure = require("../database/feeStructure");
const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;
const MIN_PAYMENT = Number(process.env.MIN_FEE_PAYMENT || 10000);

const isId = (v) => mongoose.Types.ObjectId.isValid(v); // was missing before

const router = express.Router();

/* ------------------------------- Helpers -------------------------------- */
function resolveStudent(req, supplied) {
  const authId = req.student?._id ? String(req.student._id) : null;
  const given = supplied ? String(supplied) : null;
  if (authId && given && authId !== given) return { status: 403, message: "Not allowed" };
  const id = authId || given;
  if (!isId(id)) return { status: 400, message: "Student id is missing or invalid" };
  return { id };
}

async function paystack(path, options = {}) {
  const res = await fetch(`https://api.paystack.co${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status === false) throw new Error(body.message || "Paystack request failed");
  return body.data;
}

// Verifies with Paystack and records the payment once per reference.
async function creditPayment(reference) {
  const data = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (data.status !== "success") return { ok: false, reason: "not_successful", status: data.status };

  const feeId = data.metadata?.feeId;
  if (!isId(feeId)) return { ok: false, reason: "no_fee" };

  const amount = data.amount / 100; // kobo -> naira

  const fee = await Fee.findOneAndUpdate(
    {
      _id: feeId,
      "payments.reference": { $ne: reference },
      $expr: { $lte: [{ $add: ["$amountPaid", amount] }, "$totalFee"] },
    },
    {
      $inc: { amountPaid: amount },
      $push: { payments: { amount, method: "paystack", reference, recordedBy: "student", paidAt: new Date() } },
    },
    { new: true }
  );
  if (fee) return { ok: true, fee, alreadyApplied: false };

  const existing = await Fee.findById(feeId);
  if (!existing) return { ok: false, reason: "no_fee" };
  if (existing.payments.some((p) => p.reference === reference)) {
    return { ok: true, fee: existing, alreadyApplied: true };
  }
  console.error(`OVERPAYMENT: reference ${reference}, fee ${feeId}, amount ₦${amount}`);
  return { ok: false, reason: "overpaid" };
}

/* -------------------------------- Login --------------------------------- */
router.post("/student/login", async (req, res) => {
  try {
    const { studentName, studentId } = req.body;
    if (!studentName || !studentId) {
      return res.status(400).json({ message: "Student name and ID are required" });
    }
    const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = studentName.trim().split(/\s+/).map(escape);

    // every part of the name must appear
    const student = await Student.findOne({
      studentId: studentId.trim(),
      $and: parts.map((p) => ({ fullname: { $regex: p, $options: "i" } })),
    });
    if (!student) return res.status(404).json({ message: "User not found" });

    res.status(200).json({ student });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

/* ------------------------- GET fees + history --------------------------- */
router.get("/student-fees/:studentId", async (req, res) => {
  try {
    const who = resolveStudent(req, req.params.studentId);
    if (!who.id) return res.status(who.status).json({ message: who.message });

   let studentClass = null;

    const student = await Student.findOne({ _id: who.id });

    const className = student.className.trim().toUpperCase();

    if (/^SS\s*[1-3]$/.test(className)) {
        studentClass = 'Senior';
    } 
    else if (/^JSS\s*[1-3]$/.test(className)) {
        studentClass = 'Junior';
    } 
    else if (/^BASIC\s*[1-6]$/.test(className)) {
        studentClass = 'Basic';
    } 
    else if (/^(BASIC\s*)?NURSERY\s*[1-3]$/.test(className)) {
        studentClass = 'Nursery';
    } 
    else if (/^(PRE NURSERY|NURSERY)$/.test(className)) {
        studentClass = 'Nursery';
    }
    
    const [fees, structure] = await Promise.all([
      Fee.find({ student: who.id }).sort({ createdAt: -1 }).lean(), // was { _id: studentId }
      FeeStructure.findOne({className:studentClass})
     ]);
    const history = fees
      .flatMap((fee) =>
        (fee.payments || []).map((p) => ({
          id: p._id,
          feeId: fee._id,
          term: fee.term,
          session: fee.session,
          amount: p.amount,
          method: p.method,
          reference: p.reference,
          paidAt: p.paidAt,
        }))
      )
      .sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));

    res.status(200).json({
      fees,
      feeStructure: {
        oldStudent: structure?.oldStudent ?? 0,
        newStudent: structure?.newStudent ?? 0,
      },
      history,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

/* --------------- POST select old/new student (creates fee) --------------- */
router.post("/student-fees/:studentId/select-type", async (req, res) => {
  try {
    const who = resolveStudent(req, req.params.studentId);
    if (!who.id) return res.status(who.status).json({ message: who.message });

    const { studentType, term, session } = req.body;
    if (!["old", "new"].includes(studentType)) {
      return res.status(400).json({ message: "Choose old or new student" });
    }
    if (!term || !session) return res.status(400).json({ message: "Term and session are required" });

    const [student, structure] = await Promise.all([Student.findById(who.id), FeeStructure.findOne()]);
    if (!student) return res.status(404).json({ message: "Student not found" });

    const totalFee = studentType === "old" ? structure?.oldStudent : structure?.newStudent;
    if (!totalFee) return res.status(400).json({ message: "Fee not set for this student type" });

    let fee = await Fee.findOne({ student: who.id, term, session });
    if (fee) {
      if (fee.amountPaid > 0 && fee.studentType !== studentType) {
        return res.status(409).json({ message: "Payment already started, type can't be changed" });
      }
      if (fee.amountPaid === 0) {
        fee.totalFee = totalFee;
        fee.studentType = studentType;
        await fee.save();
      }
    } else {
      fee = await Fee.create({
        student: who.id,
        studentId: student.studentId,
        studentName: student.fullname,
        className: student.className,
        studentType,
        term,
        session,
        totalFee,
        amountPaid: 0,
        payments: [],
      });
    }
    res.status(200).json({ fee });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to save selection" });
  }
});

/* --------------------------- POST initialize ---------------------------- */
router.post("/student-fees/:id/initialize", async (req, res) => {
  try {
    const { id } = req.params;
    const who = resolveStudent(req, req.body.studentId);
    if (!who.id) return res.status(who.status).json({ message: who.message });

    const email = String(req.body.email || "").trim();
    const amount = Math.round(Number(req.body.amount) * 100) / 100;

    if (!isId(id)) return res.status(400).json({ message: "Invalid fee record" });
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ message: "Enter a valid amount" });

    const fee = await Fee.findOne({ _id: id, student: who.id });
    if (!fee) return res.status(404).json({ message: "Fee record not found" });

    const balance = fee.totalFee - fee.amountPaid;
    if (balance <= 0) return res.status(400).json({ message: "This fee is already fully paid" });
    if (amount > balance) {
      return res.status(400).json({ message: `Amount cannot be more than your balance of ₦${balance.toLocaleString("en-NG")}` });
    }
    if (amount < MIN_PAYMENT && amount !== balance) {
      return res.status(400).json({ message: `Minimum payment is ₦${MIN_PAYMENT.toLocaleString("en-NG")}` });
    }

    const reference = `FEE-${fee._id}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;

    const data = await paystack("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email,
        amount: Math.round(amount * 100),
        currency: "NGN",
        reference,
        channels: ["card", "bank_transfer"],
        metadata: {
          feeId: String(fee._id),
          studentId: fee.studentId,
          studentName: fee.studentName,
          term: fee.term,
          session: fee.session,
        },
      }),
    });

    res.status(200).json({
      accessCode: data.access_code,
      reference: data.reference,
      authorizationUrl: data.authorization_url,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to start payment" });
  }
});

/* ------------------------------ POST verify ------------------------------ */
router.post("/student-fees/verify", async (req, res) => {
  try {
    const who = resolveStudent(req, req.body.studentId);
    if (!who.id) return res.status(who.status).json({ message: who.message });

    const reference = String(req.body.reference || "").trim();
    if (!reference) return res.status(400).json({ message: "Reference is required" });

    const result = await creditPayment(reference);

    if (!result.ok) {
      if (result.reason === "not_successful") return res.status(402).json({ message: `Payment status: ${result.status}` });
      if (result.reason === "overpaid") {
        return res.status(409).json({ message: "Your payment was received but is more than your balance. Please contact the school office." });
      }
      return res.status(404).json({ message: "Fee record not found" });
    }

    res.status(200).json({
      message: result.alreadyApplied ? "Payment already confirmed" : "Payment confirmed",
      fee: result.fee,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to confirm payment" });
  }
});

/* ------------------------------- Webhook -------------------------------- */
// Paystack calls this itself, so the history updates even if the browser closes.
router.post("/paystack/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  const signature = req.headers["x-paystack-signature"];
  const expected = crypto.createHmac("sha512", PAYSTACK_SECRET_KEY || "").update(req.body).digest("hex");
  if (!signature || signature !== expected) return res.sendStatus(401);

  res.sendStatus(200);
  try {
    const event = JSON.parse(req.body.toString());
    if (event.event === "charge.success") await creditPayment(event.data.reference);
  } catch (err) {
    console.error("Webhook error:", err);
  }
});

router.get("/student-result-data/:studentId", async (req, res) => {
    try {
       
        const result = await Result.find({ studentId: req.params.studentId, status:'Published' });

        // Add logic to fetch and return student results
        res.status(200).json({ message: "Student results fetched successfully", data: result });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Unable to fetch student results" });
    }
});

module.exports = router

/* In app.js (webhook BEFORE express.json()):
 *
 *   const { studentRouter, webhookRouter } = require("./routes/studentFees");
 *   app.use("/api/paystack", webhookRouter);
 *   app.use(express.json());
 *   app.use("/api", studentRouter);
 *
 * Paystack dashboard > Settings > API Keys & Webhooks:
 *   Webhook URL = https://your-domain/api/paystack/webhook
 */