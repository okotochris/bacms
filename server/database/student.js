const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
  {
    fullname: {
      type: String,
      require: true,
      trim: true,
    },
    studentId:{
        type:String,
        trim:true,
        require:true,
        unique:true
    },
    admissionNo: {
      type: String,
      require: true,
      trim: true,
    },
    className: {
      type: String,
      require: true,
      trim: true,
    },
    gender: {
      type: String,
      require: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      default: "Active",
    },
    schoolFees: {
      type: Boolean,
      default: false,
    },
    image: {
      profileImage: String,
      public_id: String,
    },
    blacklist:{
      status:{
        type:Boolean,
        default:false
      },
      reason:String,
      
    },
    guardianName: String,
    guardianContact: String,
    guardianRelationshipStatus: String,
    address:String,
    dob:String,

  },
  { timestamps: true },
);

const student = mongoose.model('student', studentSchema)

module.exports = student
