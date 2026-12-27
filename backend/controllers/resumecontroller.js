


const Resume = require('../models/resumeModel.js');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { validateResumeObject, publicResumeDTO } = require('../utils/resumeSafety');
const validId = (id) => mongoose.isObjectIdOrHexString(id);
const validTemplate = (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v);

const getResumeBySlug = async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
        if (!/^[a-z0-9-]{1,180}$/.test(req.params.slug)) return res.status(404).json({message:'Resume not found'});
        const resume = await Resume.findOneAndUpdate({ slug: req.params.slug, isPublic: true }, { $inc: { views: 1 } }, { timestamps: false, new: true }).select('title slug resumeData').lean();
        
        if (resume) {
            res.status(200).json(publicResumeDTO(resume));
        } else {
            res.status(404).json({ message: 'Resume not found or is private' });
        }
    } catch (error) {
        res.status(500).json({ message: 'Error fetching public resume.' });
    }
};

const getMyResumes = async (req, res) => {
    try {
        const resumes = await Resume.find({ user: req.user._id }).select('-resumeData').sort({updatedAt:-1}).lean();
        res.status(200).json(resumes);
    } catch (error) {
        res.status(500).json({ message: 'Server error while fetching resumes.' });
    }
};

const getResumeById = async (req, res) => {
    try {
        if (!validId(req.params.id)) return res.status(404).json({message:'Resume not found'});
        const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
        if (resume && resume.user.toString() === req.user._id.toString()) {
            res.status(200).json(resume);
        } else {
            res.status(404).json({ message: 'Resume not found' });
        }
    } catch (error) {
        res.status(500).json({ message: 'Server error while fetching resume.' });
    }
};

const createResume = async (req, res) => {
    try {
        const { templateName, resumeData, title, documentStyle } = req.body;
        const safeResumeData = resumeData ?? {};
        if (!validateResumeObject(safeResumeData) || (documentStyle !== undefined && !validateResumeObject(documentStyle)) || (templateName !== undefined && !validTemplate(templateName)) || (title !== undefined && typeof title !== 'string')) return res.status(400).json({message:'Invalid resume data.'});
        
        const name = safeResumeData.personalDetails?.name || safeResumeData.personalInfo?.firstName || 'resume';
        const baseSlug = (typeof name === 'string' ? name : 'resume').toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0,100) || 'resume';
        const uniqueID = crypto.randomBytes(8).toString('hex');
        const slug = `${baseSlug}-${uniqueID}`;

        const resume = new Resume({
            user: req.user._id,
            title: (title || '').trim().slice(0,120) || 'Untitled Resume',
            templateName: templateName || 'jakes-resume',
            resumeData: safeResumeData,
            ...(documentStyle !== undefined ? {documentStyle} : {}),
            slug, 
            isPublic: false 
        });
        
        const createdResume = await resume.save();
        res.status(201).json(createdResume);
    } catch (error) {
        console.error('Create resume failed:', error.code || error.name);
        res.status(400).json({ message: 'Error creating resume.' });
    }
};

const updateResume = async (req, res) => {
    try {
        const { resumeData, templateName, isPublic, slug, title, documentStyle } = req.body;
        if ((resumeData !== undefined && !validateResumeObject(resumeData)) || (documentStyle !== undefined && !validateResumeObject(documentStyle)) || (templateName !== undefined && !validTemplate(templateName)) || (isPublic !== undefined && typeof isPublic !== 'boolean') || (slug !== undefined && (typeof slug !== 'string' || !/^[a-z0-9-]{1,180}$/i.test(slug))) || (title !== undefined && typeof title !== 'string')) return res.status(400).json({message:'Invalid resume update.'});
        if (!validId(req.params.id)) return res.status(404).json({message:'Resume not found'});
        const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });

        if (resume && resume.user.toString() === req.user._id.toString()) {
            
            // 🚀 CRITICAL ARCHITECTURE FIX: Deep nested save protection
            if (resumeData) {
                resume.resumeData = resumeData;
                resume.markModified('resumeData'); // <--- Forces MongoDB to save nested array changes
            }

            if (templateName) resume.templateName = templateName;
            if (typeof title === 'string' && title.trim()) resume.title = title.trim().slice(0, 120);
            if (documentStyle && typeof documentStyle === 'object' && !Array.isArray(documentStyle)) {
                resume.documentStyle = documentStyle;
                resume.markModified('documentStyle');
            }
            if (isPublic !== undefined) resume.isPublic = isPublic;
            
            if (slug && slug !== resume.slug) {
                resume.slug = slug.toLowerCase().replace(/[^a-z0-9]/g, '-');
            }

            const updatedResume = await resume.save();
            res.status(200).json(updatedResume);
        } else {
            res.status(404).json({ message: 'Resume not found' });
        }
    } catch (error) {
        console.error('Update resume failed:', error.code || error.name);
        res.status(400).json({ message: 'Error updating resume.' });
    }
};

const deleteResume = async (req, res) => {
    try {
        if (!validId(req.params.id)) return res.status(404).json({message:'Resume not found'});
        const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
        if (resume && resume.user.toString() === req.user._id.toString()) {
            await resume.deleteOne();
            res.status(200).json({ message: 'Resume removed' });
        } else {
            res.status(404).json({ message: 'Resume not found' });
        }
    } catch (error) {
        res.status(500).json({ message: 'Server error while deleting resume.' });
    }
};

module.exports = {
    getMyResumes,
    getResumeById,
    getResumeBySlug,
    createResume,
    updateResume,
    deleteResume,
};