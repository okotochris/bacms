// routes/fees.js
const express = require("express");
const mongoose = require("mongoose");

const Fee = require('../database/paymentHistory')
const FeeStructure = require('../database/feeStructure')
const Student = require('../database/student') // <- your existing student model (adjust the path/name)

const router = express.Router();

// Replace with your real admin auth middleware
const requireAuth = (req, res, next) => next();

const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const toAmount = (v) => Math.round(Number(v) * 100) / 100;




/* ---------------------------------------------------------------------------
 * POST /api/fees
 * body: { studentRef, studentType: "old" | "new", term, session, amountPaid? }
 * The total fee comes from the fee structure, never from the browser.
 * ------------------------------------------------------------------------ */
router.post("/fees", requireAuth, async (req, res) => {
  try {
    const { studentRef, studentType, term, session } = req.body;
    const initialPayment = req.body.amountPaid ? toAmount(req.body.amountPaid) : 0;

    if (!isId(studentRef)) {
      return res.status(400).json({ message: "Invalid student" });
    }
    if (!["old", "new"].includes(studentType)) {
      return res.status(400).json({ message: "Choose old or new student" });
    }
    if (!term || !session) {
      return res.status(400).json({ message: "Term and session are required" });
    }

    const student = await Student.findById(studentRef).lean();
    if (!student) return res.status(404).json({ message: "Student not found" });

    const structure = await FeeStructure.findOne()

    const totalFee = Number(
      studentType === "old" ? structure?.oldStudent : structure?.newStudent
    );

    if (!totalFee || totalFee <= 0) {
      return res.status(400).json({ message: "Set the fee structure first" });
    }
    if (!Number.isFinite(initialPayment) || initialPayment < 0 || initialPayment > totalFee) {
      return res.status(400).json({ message: "Initial payment cannot be more than the total fee" });
    }

    const fee = await Fee.create({
      student: student._id,
      studentName: student.fullname || student.studentName,
      studentId: student.studentId,
      className: student.className,
      studentType,
      term,
      session,
      totalFee,
      amountPaid: initialPayment,
      payments: initialPayment > 0 ? [{ amount: initialPayment, method: "cash" }] : [],
    });

    res.status(201).json({ message: "Fee record created", fee });
  } catch (err) {
    if (err.code === 11000) {
      return res
        .status(409)
        .json({ message: "This student already has a fee record for that term and session" });
    }
    console.log(err);
    res.status(500).json({ message: "server error" });
  }
});

/* ---------------------------------------------------------------------------
 * POST /api/fees/:id/payment     body: { amount, method?, reference? }
 * Part or full payment. The balance check happens inside the update itself,
 * so two payments at the same moment can never push a student over the total.
 * ------------------------------------------------------------------------ */
router.post("/fees/:id/payment", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const amount = toAmount(req.body.amount);
    const method = ["cash", "transfer", "pos", "paystack", "other"].includes(req.body.method)
      ? req.body.method
      : "cash";

    if (!isId(id)) return res.status(400).json({ message: "Invalid fee record" });
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: "Enter a valid payment amount" });
    }

    const fee = await Fee.findOneAndUpdate(
      {
        _id: id,
        $expr: { $lte: [{ $add: ["$amountPaid", amount] }, "$totalFee"] },
      },
      {
        $inc: { amountPaid: amount },
        $push: {
          payments: {
            amount,
            method,
            reference: req.body.reference,
            recordedBy: req.user?.name || req.user?.email,
          },
        },
      },
      { new: true }
    );

    if (!fee) {
      const existing = await Fee.findById(id).lean();
      if (!existing) return res.status(404).json({ message: "Fee record not found" });

      const balance = existing.totalFee - existing.amountPaid;
      return res
        .status(400)
        .json({ message: `Payment cannot be more than the balance of ₦${balance.toLocaleString("en-NG")}` });
    }

    res.status(200).json({ message: "Payment recorded", fee });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "server error" });
  }
});



// In app.js:
//   const feesRouter = require("./routes/fees");
//   app.use("/api", feesRouter);

router.get('/payment-history-feestructure', async(req, res)=>{
    try{
        const feeStructure = await FeeStructure.find()
        const history = await Fee.find()
        res.status(200).json({feeStructure, history})
    }catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})

router.post('/feeStructure', async(req, res)=>{
    try{
        const feeStructure = await FeeStructure.findOne({className:req.body.className})

        if(feeStructure){
            await FeeStructure.findOneAndUpdate({_id:feeStructure._id}, {
                $set: req.body
            })
        }else{
            await FeeStructure.create(req.body)
        }
        res.status(200).json({message:"Updated"})

    }
    catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})
module.exports = router