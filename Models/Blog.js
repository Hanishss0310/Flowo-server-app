const mongoose = require('mongoose');

const blogSchema = new mongoose.Schema({
  title: { 
    type: String, 
    required: [true, 'Title is required'],
    trim: true 
  },
  category: { 
    type: String, 
    enum: ['Newsletter', 'Tips', 'Insight', 'Trends'], 
    default: 'Newsletter' 
  },
  readTime: { 
    type: String, 
    default: '5 min read' 
  },
  description: { 
    type: String, 
    required: [true, 'Description is required'] 
  },
  image: { 
    type: String, 
    required: [true, 'Featured image is required'] 
  },
  cornerColor: { 
    type: String, 
    default: '#6366f1' // Default Indigo
  }
}, { timestamps: true });

module.exports = mongoose.model('Blog', blogSchema);