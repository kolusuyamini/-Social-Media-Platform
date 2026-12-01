const express = require('express');
const Post = require('../models/Post');
const auth = require('../middleware/authMiddleware');

const router = express.Router();

// Get all posts (feed) or only followed users' posts (?followingOnly=true)
router.get('/', auth, async (req, res) => {
  try {
    const posts = await Post.find()
      .populate('author', 'username bio followers')
      .populate('comments.author', 'username')
      .sort({ createdAt: -1 });

    res.json(posts);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load posts.', error: err.message });
  }
});

// Create a post
router.post('/', auth, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Post content cannot be empty.' });
    }

    const post = await Post.create({
      author: req.userId,
      content: content.trim(),
    });

    const populatedPost = await Post.findById(post._id)
      .populate('author', 'username bio followers')
      .populate('comments.author', 'username');

    res.status(201).json(populatedPost);
  } catch (err) {
    res.status(500).json({ message: 'Failed to create post.', error: err.message });
  }
});

// Delete own post
router.delete('/:id', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    if (post.author.toString() !== req.userId) {
      return res.status(403).json({ message: 'You can only delete your own posts.' });
    }

    await post.deleteOne();
    res.json({ message: 'Post deleted.' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete post.', error: err.message });
  }
});

// Toggle like on a post
router.post('/:id/like', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    const alreadyLiked = post.likes.some((id) => id.toString() === req.userId);

    if (alreadyLiked) {
      post.likes = post.likes.filter((id) => id.toString() !== req.userId);
    } else {
      post.likes.push(req.userId);
    }

    await post.save();

    res.json({
      likes: post.likes,
      likesCount: post.likes.length,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to toggle like.', error: err.message });
  }
});

// Add a comment to a post
router.post('/:id/comments', auth, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Comment cannot be empty.' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    post.comments.push({
      author: req.userId,
      text: text.trim(),
    });

    await post.save();

    const updatedPost = await Post.findById(post._id)
      .populate('author', 'username bio followers')
      .populate('comments.author', 'username');

    res.status(201).json(updatedPost.comments);
  } catch (err) {
    res.status(500).json({ message: 'Failed to add comment.', error: err.message });
  }
});

module.exports = router;