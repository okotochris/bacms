const mongoose = require('mongoose');

const feeStructureSchema = mongoose.Schema({
   
        oldStudent:Number,
        newStudent:Number,
    

}, {timestamps: true});

const FeeStructure = mongoose.model("FeeStructure", feeStructureSchema);
module.exports = FeeStructure;  