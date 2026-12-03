// models/Fee.js
// One fee record per student, per term and session. Payments are stored inside it.
const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema({
  amount: { type: Number, required: true, min: 1 },
  method: {
    type: String,
    enum: ["cash", "transfer", "pos", "paystack", "other"],
    default: "cash",
  },
  reference: { type: String, trim: true },
  recordedBy: { type: String, trim: true },
  paidAt: { type: Date, default: Date.now },
});

const feeSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "student", required: true },

    // copied from the student when the record is created
    studentName: { type: String, required: true, trim: true },
    studentId: { type: String, trim: true },
    className: { type: String, required: true, trim: true },

    studentType: { type: String, enum: ["old", "new"], required: true },
    term: { type: String, required: true, trim: true },
    session: { type: String, required: true, trim: true },

    totalFee: { type: Number, required: true, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 },
    payments: [paymentSchema],
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// A student can only have one fee record for a given term and session
feeSchema.index({ student: 1, term: 1, session: 1 }, { unique: true });

feeSchema.virtual("balance").get(function () {
  return this.totalFee - this.amountPaid;
});

feeSchema.virtual("status").get(function () {
  if (this.amountPaid >= this.totalFee) return "Paid";
  if (this.amountPaid > 0) return "Part Payment";
  return "Unpaid";
});

module.exports = mongoose.models.Fee || mongoose.model("Fee", feeSchema);