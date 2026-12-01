const express = require('express');
const User = require('../models/User');
const Post = require('../models/Post');
const auth = require('../middleware/authMiddleware');

const router = express.Router();

// Get all users (for follow suggestions / directory)
router.get('/', auth, async (req, res) => {
  try {
    const users = await User.find()
      .select('-password -email')
      .sort({ createdAt: -1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load users.', error: err.message });
  }
});

// Get single user profile + their posts
router.get('/:id', auth, async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password -email')
      .populate('followers', 'username bio')
      .populate('following', 'username bio');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const posts = await Post.find({ author: user._id })
      .populate('author', 'username bio')
      .populate('comments.author', 'username')
      .sort({ createdAt: -1 });

    res.json({ user, posts });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load profile.', error: err.message });
  }
});

// Update current user's bio
router.put('/me/bio', auth, async (req, res) => {
  try {
    const { bio } = req.body;
    const updatedUser = await User.findByIdAndUpdate(
      req.userId,
      { bio: (bio || '').trim().slice(0, 200) },
      { new: true }
    ).select('-password -email');

    res.json(updatedUser);
  } catch (err) {
    res.status(500).json({ message: 'Failed to update bio.', error: err.message });
  }
});

// Follow / Unfollow a user
router.post('/:id/follow', auth, async (req, res) => {
  try {
    const targetUserId = req.params.id;

    if (targetUserId === req.userId) {
      return res.status(400).json({ message: 'You cannot follow yourself.' });
    }

    const targetUser = await User.findById(targetUserId);
    const currentUser = await User.findById(req.userId);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const isFollowing = currentUser.following.some(
      (id) => id.toString() === targetUserId
    );

    if (isFollowing) {
      currentUser.following = currentUser.following.filter(
        (id) => id.toString() !== targetUserId
      );
      targetUser.followers = targetUser.followers.filter(
        (id) => id.toString() !== req.userId
      );
    } else {
      currentUser.following.push(targetUserId);
      targetUser.followers.push(req.userId);
    }

    await currentUser.save();
    await targetUser.save();

    res.json({
      following: !isFollowing,
      followersCount: targetUser.followers.length,
      currentUserFollowing: currentUser.following,
    });
  } catch (err) {
    res.status(500).json({ message: 'Follow action failed.', error: err.message });
  }
});

module.exports = router;