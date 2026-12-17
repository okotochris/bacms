const express = require('express');
const Student = require('../database/student')
const upload = require('../middleware/upload')
const cloudinary = require('../utilities/cloudinary')
const Teacher = require('../database/teacher')
const Subject = require('../database/subject')
const PaymentHistory = require('../database/paymentHistory')
const Result = require('../database/result')
const bcrypt = require('bcrypt')
const FeeStructure = require('../database/feeStructure')
const Grading = require('../database/grading')
const Accademic = require('../database/accademic')
const fs = require('fs/promises');


const router = express.Router()



router.get('/migrate-results', async (req, res) => {
  try {
    const OLD_SESSION = '2025/2026';
    const NEW_SESSION = '2026/2027';
    const confirm = req.query.confirm === 'true';

    const oldResults = await Result.find({
      session: OLD_SESSION
    });

    const report = {
      totalOldRecords: oldResults.length,
      updated: 0,
      merged: 0,
      deleted: 0,
      subjectConflicts: [],
      errors: []
    };

    // PREVIEW MODE
    if (!confirm) {
      for (const oldResult of oldResults) {
        const existingResult = await Result.findOne({
          studentId: oldResult.studentId,
          className: oldResult.className,
          session: NEW_SESSION,
          term: oldResult.term
        });

        if (!existingResult) {
          report.updated++;
        } else {
          report.merged++;

          const existingSubjects = new Set(
            existingResult.subject.map(s =>
              s.subjectName.trim().toLowerCase()
            )
          );

          const conflicts = oldResult.subject
            .filter(s => existingSubjects.has(
              s.subjectName.trim().toLowerCase()
            ))
            .map(s => s.subjectName);

          if (conflicts.length) {
            report.subjectConflicts.push({
              studentId: oldResult.studentId,
              studentName: oldResult.studentName,
              className: oldResult.className,
              term: oldResult.term,
              duplicateSubjects: conflicts
            });
          }
        }
      }

      return res.send(`
        <h2>Migration Preview</h2>
        <pre>${JSON.stringify(report, null, 2)}</pre>
        <p>Review the report before proceeding.</p>
        <a href="?confirm=true"
           onclick="return confirm('Are you sure you want to migrate these results?')"
           style="display:inline-block;padding:12px 20px;background:#096CCE;color:white;text-decoration:none;border-radius:6px">
           Execute Migration
        </a>
      `);
    }

    // EXECUTION MODE
    for (const oldResult of oldResults) {
      try {
        const existingResult = await Result.findOne({
          studentId: oldResult.studentId,
          className: oldResult.className,
          session: NEW_SESSION,
          term: oldResult.term
        });

        // No existing result: update session directly.
        if (!existingResult) {
          const result = await Result.updateOne(
            { _id: oldResult._id, session: OLD_SESSION },
            { $set: { session: NEW_SESSION } }
          );

          if (result.modifiedCount === 1) {
            report.updated++;
          }

          continue;
        }

        // Existing result: merge subjects.
        const mergedSubjects = [...existingResult.subject];

        const subjectNames = new Set(
          mergedSubjects.map(s =>
            s.subjectName.trim().toLowerCase()
          )
        );

        const conflicts = [];

        for (const subject of oldResult.subject) {
          const name = subject.subjectName.trim().toLowerCase();

          if (subjectNames.has(name)) {
            conflicts.push(subject.subjectName);
            continue;
          }

          mergedSubjects.push(subject);
          subjectNames.add(name);
        }

        if (conflicts.length) {
          report.subjectConflicts.push({
            studentId: oldResult.studentId,
            studentName: oldResult.studentName,
            className: oldResult.className,
            term: oldResult.term,
            duplicateSubjects: conflicts
          });

          // Preserve the old document for manual review.
          // Do not delete potentially important scores.
          continue;
        }

        // Save merged subjects first.
        await Result.updateOne(
          { _id: existingResult._id },
          { $set: { subject: mergedSubjects } }
        );

        // Delete old document after successful merge.
        const deletion = await Result.deleteOne({
          _id: oldResult._id,
          session: OLD_SESSION
        });

        if (deletion.deletedCount === 1) {
          report.merged++;
          report.deleted++;
        }

      } catch (error) {
        report.errors.push({
          studentId: oldResult.studentId,
          message: error.message
        });
      }
    }

    return res.send(`
      <h2>Migration Completed</h2>
      <pre>${JSON.stringify(report, null, 2)}</pre>
      <a href="/migrate-results">Check remaining old results</a>
    `);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});



router.get('/dashboard', async(req, res)=>{
    try{
        const students = await Student.find()
        const results = await Result.countDocuments()
        const payments = await PaymentHistory.find()
        res.status(200).json({students, payments, results, message:'successfull'})

    }catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})

router.get('/student', async(req, res)=>{
    try{
       const data = await Student.find().sort({createdAt:-1})
        res.status(200).json({data, message:'successfull'})
    }catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})
router.delete('/student/:_id', async(req, res)=>{
    try{
        const student = await Student.findOne({_id:req.params._id})
        if(student.image.public_id){
            await cloudinary.uploader.destroy(student.image.public_id)
        }
        await Student.findOneAndDelete({_id:req.params._id})
        res.status(200).json({message:"deleted"})
    }catch(err){
        console.log(err)
    }
})
router.get('/student/:_id', async(req, res)=>{
    try{
        const student = await Student.findOne({_id:req.params._id})
        if(!student){
            return res.status(404).json({message:"student not found"})
        }
        
        res.status(200).json({student})
    }catch(err){
        res.status(500).json({message:'server error'})
        console.log(err)
    }
})
router.post('/student', upload.single('profileImage'), async (req, res) => {
  let uploadedImage = null;

  try {
    let image = {
      profileImage: '',
      public_id: ''
    };

    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: 'bacms/students',
        resource_type: 'image'
      });

      uploadedImage = result;

      image = {
        profileImage: result.secure_url,
        public_id: result.public_id
      };

      // Remove temporary uploaded file
      await fs.unlink(req.file.path);
    }

    const student = await Student.create({
      ...req.body,
      image
    });

    return res.status(201).json({
      message: 'Student created successfully',
      student
    });

  } catch (err) {
    console.error(err);

    // Clean up temporary file if it still exists
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }

    // Remove Cloudinary image if database creation failed
    if (uploadedImage?.public_id) {
      await cloudinary.uploader.destroy(uploadedImage.public_id)
        .catch(console.error);
    }

    return res.status(500).json({
      message: 'Server error unable to save student'
    });
  }
});

router.patch('/student', upload.single('profileImage'), async (req, res) => {
  let uploadedImage = null;

  try {
    const studentOldInfo = await Student.findOne({
      studentId: req.body.studentId
    });

    if (!studentOldInfo) {
      return res.status(404).json({
        message: 'Student not found'
      });
    }

    // Preserve the existing image
    let image = studentOldInfo.image;
  
    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: 'bacms/students',
        resource_type: 'image'
      });

      uploadedImage = result;

      image = {
        profileImage: result.secure_url,
        public_id: result.public_id
      };
    }

    const student = await Student.findOneAndUpdate(
      { studentId: studentOldInfo.studentId },
      {
        ...req.body,
        image
      },
      {
        new: true,
        runValidators: true
      }
    );

    // Delete old image only after successful database update
    if (req.file && studentOldInfo.image?.public_id) {
      await cloudinary.uploader.destroy(
        studentOldInfo.image.public_id
      );
    }

    return res.status(200).json({
      message: 'Student updated successfully',
      student
    });

  } catch (err) {
    console.error(err);

    if (uploadedImage?.public_id) {
      await cloudinary.uploader.destroy(uploadedImage.public_id)
        .catch(console.error);
    }

    return res.status(500).json({
      message: 'Server error unable to update student'
    });

  } finally {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }
  }
});

router.get('/student-result/:className', async(req, res)=>{
     try{
        const {className} = req.params
        const student = await Student.find({className})
        const subject = await Subject.find({
            classes:{
                $in:[className]
            }
        });
        const results = await Result.find({className})

        res.status(200).json({student, subject, results, message:"successful"})
    }catch(err){
        console.log(err)
        res.status(500).json({message:"Server error"})
    }
})
router.get('/teacher', async(req, res)=>{
    try{
        const teacher = await Teacher.find().sort({createdAt:-1})
        res.status(200).json({teacher, message:'successful'})
    }catch(err){
        console.log(err)
        res.status(500).json({message:'Server error'})
    }
})

router.post('/teacher', async(req, res)=>{
    try{
        const hashedPassword = await bcrypt.hash(req.body.password, 12)
        const teacher = await Teacher.create({...req.body, password: hashedPassword})
        res.status(200).json({teacher, message:"successful"})
    }catch(err){
        console.log(err)
        res.status(500).json({message:"Server error"})
    }
})

router.delete('/teacher/:_id', async(req, res)=>{
     try{
        const {_id} = req.params
        await Teacher.findOneAndDelete({_id})
        res.status(200).json({message:"deleted"})
    }catch(err){
        console.log(err)
        res.status(500).json({message:"Server error"})
    }
})

router.get('/subject', async(req, res)=>{
    try{
        const subject = await Subject.find()
        const result = await Result.find()
        res.status(200).json({subject, result})
    }catch(err){
        console.log(err)
        res.status(500).json({message:"Server error"})
    }
})
router.post('/subject', async(req, res)=>{
    try{
        const subject = await Subject.create(req.body)
        res.status(200).json({subject})
    }catch(err){
        console.log(err)
        res.status(500).json({message:"Server error"})
    }
})
router.delete('/subject/:_id', async(req, res)=>{
    try{
        const {_id} = req.params
        const subject = await Subject.findOneAndDelete({_id})
        res.status(200).json({subject})
    }catch(err){
        console.log(err)
        res.status(500).json({message:"Server error"})
    }
})

router.get('/result_subject', async(req, res)=>{
    try{
        const result = await Result.find().sort({createdAt:-1})
        const subject = await Subject.find()
        res.status(200).json({result, subject, message:'successfull'})

    }catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})

//FEE STRUCTURE
router.get('/fee_structure', async(req, res)=>{
    try{
        const feeStructure = await FeeStructure.find().sort({createdAt:-1})
        res.status(200).json({feeStructure, message:'successfull'})

    }catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})
router.post('/fee_structure', async(req, res)=>{
    try{
        const feeStructure = await FeeStructure.create(req.body)
        res.status(200).json({feeStructure, message:'successfull'})

    }catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})

//SETTING ROUTES
router.get('/all_details', async(req, res)=>{
    try{
        const accademic = await Accademic.findOne()
        const grades = await Grading.find()
        const feeStructure = await FeeStructure.find()

        res.status(200).json({accademic, grades, feeStructure})
    }catch(err){
        res.status(500).json({message:'server error'})
        console.log(err)
    }
})

router.post('/academic', async(req, res)=>{
    try{
     
       const accademic = await Accademic.create(req.body)
       res.status(200).json({accademic})
    }catch(err){
        console.log(err)
        res.status(500).json({message:"server error"})
    }
})

router.post('/grades', async(req, res)=>{
    try{
        const schoolGrades = req.body.grades
        for(let i =0; i < schoolGrades.length; i++){
             await Grading.create(schoolGrades[i])
        }
        res.status(200).json({message:'saved'});

    }catch(err){
        console.log(err)
        res.status(500).json({message:'server error'})
    }
})


router.post('/account/profile', async (req, res) => {
  try {
   
    const { userId, currentPassword, newPassword, fullname, email } = req.body;
    if(!newPassword){
        await Teacher.findOneAndUpdate({_id:userId}, {fullname, email})
        return res.status(200).json({message:'name and email updated'})
    }
    // Find user
    const user = await Teacher.findById(userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    // Check role
    if (user.role !== 'admin') {
      return res.status(403).json({
        message: "You are not authorized to make this change"
      });
    }

    // Verify current password
    const isPassword = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isPassword) {
      return res.status(401).json({
        message: "Your current password is wrong"
      });
    }

    // Validate new password
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({
        message: "New password must be at least 8 characters"
      });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password
    await Teacher.findByIdAndUpdate(userId, {
      $set: { password: hashedPassword, email, fullname }
    });

    return res.status(200).json({
      message: "Password updated successfully"
    });

  } catch (err) {
    console.error(err);

    return res.status(500).json({
      message: "Server error"
    });
  }
});

router.get('/results', async(req, res)=>{

  try {
    const { studentClass, session, term, resultId } = req.query;
    if (!studentClass || !session || !term) {
      return res.status(400).json({
        message: "Class, session and term are required",
      });
    }
    if(resultId){
      const result = await Result.findOne({_id:resultId})
      return res.status(200).json({
        success: true,
        count: 1,
        results: [result],
      });
    }
    const results = await Result.find({
      className:studentClass,
      session,
      term,
    }).sort({ position: 1 });

    return res.status(200).json({
      success: true,
      count: results.length,
      results,
    });
   

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch class results",
    });
  }

})

//ALL BLACKLISTED STUDENTS
router.get('/blacklist', async (req, res)=>{
  try{
 
    const student = await Student.find({'blacklist.status':true})
    res.status(200).json(student)
  }catch(err){
    console.log(err)
    res.status(500).json({message:'server error'})
  }
})
//ADD STUDENT TO BLACKLIST
router.patch('/blacklist', async(req, res)=>{
  try{
    const {studentId, reason} = req.body
    await Student.findOneAndUpdate({_id:studentId}, {
      blacklist:{
        status:true,
        reason:reason
      }

    })
    res.status(200).json({message:'Added'})
  }catch(err){
    console.log(err)
    res.status(500).json({message:'server error'})
  }
})

//REMOVE STUDENT FROM BLACKLIST
router.delete('/blacklist/:_id', async(req, res)=>{
  try{
    const _id = req.params._id
    await Student.findOneAndUpdate({_id}, {
      blacklist:{
        status:false,
        reason:''
      }
    })
    res.status(200).json({message:'removed'})
  }catch(err){
    console.log(err)
    res.status(500).json({message:"server error"})
  }
})

//GET STUDENT BASE ON CLASS
router.get('/all-studentClass/:className', async (req, res)=>{

  try{
    const {className} = req.params
    const student = await Student.find({className})
    res.status(200).json(student)
  }
  catch(err){
    console.log(err)
    res.status(500).json({message:'server error'})
  }

})

router.get('/check-student-id', async (req, res) => {
  try {
    const { studentId } = req.query;
    if (!studentId) {
      return res.status(400).json({ message: 'Student ID is required' });
    }
    const student = await Student.findOne({ studentId });
    const exists = !!student;

    return res.status(200).json({ exists });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Failed to check student ID' });
  }
});


module.exports = router
