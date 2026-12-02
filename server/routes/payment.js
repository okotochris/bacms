const express = require('express')
const FeeStructure = require('../database/feeStructure')
const PaymentHistory = require('../database/paymentHistory')

const router = express.Router()

router.get('/payment-history-feestructure', async(req, res)=>{
    try{
        const feeStructure = await FeeStructure.findOne()
        const history = await PaymentHistory.find()
        res.status(200).json({feeStructure, history})
    }catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})

router.post('/feeStructure', async(req, res)=>{
    try{
        const feeStructure = await FeeStructure.findOne()
        if(feeStructure){
            await FeeStructure.findOneAndUpdate({_id:feeStructure._id}, {
                feeStructure:req.body
            })
        }else{
            await FeeStructure.create({feeStructure:req.body})
        }
        res.status(200).json({message:"Updated"})

    }
    catch(err){
        console.log(err)
    }
})
module.exports = router