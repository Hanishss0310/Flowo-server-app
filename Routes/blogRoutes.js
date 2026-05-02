const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const Blog = require('../Models/Blog');

// --- Multer Configuration for Image Uploads ---
const storage = multer.diskStorage({
  destination: './uploads/blogs',
  filename: (req, file, cb) => {
    cb(null, `blog-${Date.now()}${path.extname(file.originalname)}`);
  }
});

const upload = multer({ storage });

// 1. POST: Create a new blog (Upload Image + Save Data)
router.post('/', upload.single('image'), async (req, res) => {
  try {
    const blogData = {
      ...req.body,
      image: `/uploads/blogs/${req.file.filename}`
    };

    const newBlog = await Blog.create(blogData);
    res.status(201).json({ success: true, data: newBlog });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to upload blog' });
  }
});

// 2. GET: Fetch all blogs (Latest first)
router.get('/', async (req, res) => {
  try {
    const blogs = await Blog.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: blogs });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching blogs' });
  }
});

// 3. DELETE: Remove blog from DB
router.delete('/:id', async (req, res) => {
  try {
    const deletedBlog = await Blog.findByIdAndDelete(req.params.id);
    if (!deletedBlog) {
      return res.status(404).json({ success: false, message: 'Blog not found' });
    }
    res.status(200).json({ success: true, message: 'Blog deleted from database' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error deleting blog' });
  }
});

module.exports = router;