const API_URL = 'http://localhost:5000/api';

let state = {
  token: localStorage.getItem('token') || null,
  currentUser: JSON.parse(localStorage.getItem('user') || 'null'),
  authMode: 'login', // 'login' | 'register'
  viewMode: 'feed', // 'feed' | 'profile'
  profileUserId: null,
  users: [],
  posts: [],
};

// DOM Elements
const authSection = document.getElementById('authSection');
const appSection = document.getElementById('appSection');
const navActions = document.getElementById('navActions');
const logoBtn = document.getElementById('logoBtn');

const loginTab = document.getElementById('loginTab');
const registerTab = document.getElementById('registerTab');
const authForm = document.getElementById('authForm');
const usernameGroup = document.getElementById('usernameGroup');
const bioGroup = document.getElementById('bioGroup');
const authSubmitBtn = document.getElementById('authSubmitBtn');

const currentUserCard = document.getElementById('currentUserCard');
const usersList = document.getElementById('usersList');
const feedViewBtn = document.getElementById('feedViewBtn');
const myProfileViewBtn = document.getElementById('myProfileViewBtn');
const createPostForm = document.getElementById('createPostForm');
const postContentInput = document.getElementById('postContentInput');
const charCount = document.getElementById('charCount');
const profileBanner = document.getElementById('profileBanner');
const postsFeed = document.getElementById('postsFeed');
const toastEl = document.getElementById('toast');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toastEl.classList.add('hidden'), 2600);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function apiFetch(endpoint, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const res = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Request failed');
  }
  return data;
}

function setAuth(token, user) {
  state.token = token;
  state.currentUser = user;
  if (token && user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  } else {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }
  renderLayout();
}

function renderNavbar() {
  if (!state.currentUser) {
    navActions.innerHTML = `<span class="muted">Please log in to continue</span>`;
    return;
  }
  navActions.innerHTML = `
    <span class="muted">@${escapeHtml(state.currentUser.username)}</span>
    <button id="logoutBtn" class="btn btn-sm" type="button">Log Out</button>
  `;
  document.getElementById('logoutBtn').addEventListener('click', () => {
    setAuth(null, null);
    showToast('Logged out');
  });
}

function renderAuthForm() {
  const isRegister = state.authMode === 'register';
  loginTab.classList.toggle('active', !isRegister);
  registerTab.classList.toggle('active', isRegister);
  usernameGroup.classList.toggle('hidden', !isRegister);
  bioGroup.classList.toggle('hidden', !isRegister);
  authSubmitBtn.textContent = isRegister ? 'Create Account' : 'Log In';
}

function renderSidebar() {
  const me = state.currentUser;
  if (!me) return;

  currentUserCard.innerHTML = `
    <button class="username-link" data-userid="${me._id}">@${escapeHtml(me.username)}</button>
    <p class="muted" style="margin-top:0.35rem;">${escapeHtml(me.bio || '')}</p>
    <div class="profile-stats">
      <span><strong>${me.following ? me.following.length : 0}</strong> Following</span>
      <span><strong>${me.followers ? me.followers.length : 0}</strong> Followers</span>
    </div>
    <button id="editBioToggleBtn" class="btn btn-sm" type="button">Edit Bio</button>
    <div id="bioEditBox" class="bio-edit-box hidden">
      <input id="bioEditInput" type="text" maxlength="200" value="${escapeHtml(me.bio || '')}" />
      <button id="saveBioBtn" class="btn btn-primary btn-sm" type="button">Save</button>
    </div>
  `;

  currentUserCard.querySelector('.username-link').addEventListener('click', () => {
    openProfile(me._id);
  });

  document.getElementById('editBioToggleBtn').addEventListener('click', () => {
    document.getElementById('bioEditBox').classList.toggle('hidden');
  });

  document.getElementById('saveBioBtn').addEventListener('click', async () => {
    const newBio = document.getElementById('bioEditInput').value;
    try {
      const updated = await apiFetch('/users/me/bio', {
        method: 'PUT',
        body: JSON.stringify({ bio: newBio }),
      });
      state.currentUser = { ...state.currentUser, bio: updated.bio };
      localStorage.setItem('user', JSON.stringify(state.currentUser));
      renderSidebar();
      showToast('Bio updated');
    } catch (err) {
      showToast(err.message);
    }
  });

  const otherUsers = state.users.filter((u) => u._id !== me._id);
  if (otherUsers.length === 0) {
    usersList.innerHTML = `<p class="muted">No other users yet.</p>`;
    return;
  }

  usersList.innerHTML = otherUsers
    .map((u) => {
      const isFollowing = (me.following || []).includes(u._id);
      return `
        <div class="user-row">
          <div>
            <button class="username-link" data-userid="${u._id}">@${escapeHtml(u.username)}</button>
            <div class="muted">${u.followers ? u.followers.length : 0} followers</div>
          </div>
          <button
            class="btn btn-sm follow-btn ${isFollowing ? '' : 'btn-primary'}"
            data-targetid="${u._id}"
            type="button"
          >
            ${isFollowing ? 'Following' : 'Follow'}
          </button>
        </div>
      `;
    })
    .join('');

  usersList.querySelectorAll('.username-link').forEach((btn) => {
    btn.addEventListener('click', () => openProfile(btn.dataset.userid));
  });

  usersList.querySelectorAll('.follow-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleFollowToggle(btn.dataset.targetid));
  });
}

function renderPosts(postsToRender) {
  if (!postsToRender || postsToRender.length === 0) {
    postsFeed.innerHTML = `<div class="card"><p class="muted">No posts to display yet.</p></div>`;
    return;
  }

  const myId = state.currentUser._id;

  postsFeed.innerHTML = postsToRender
    .map((post) => {
      const authorId = post.author._id || post.author;
      const authorName = post.author.username || 'Unknown';
      const likedByMe = (post.likes || []).some((id) => id.toString() === myId);
      const isOwner = authorId.toString() === myId;
      const dateStr = new Date(post.createdAt).toLocaleString();

      const commentsHtml = (post.comments || [])
        .map(
          (c) => `
          <div class="comment-item">
            <strong>@${escapeHtml(c.author ? c.author.username : 'user')}:</strong>
            ${escapeHtml(c.text)}
          </div>
        `
        )
        .join('');

      return `
        <article class="card post-card" data-postid="${post._id}">
          <div class="post-header">
            <div>
              <button class="username-link" data-userid="${authorId}">@${escapeHtml(authorName)}</button>
              <span class="muted"> · ${dateStr}</span>
            </div>
            ${
              isOwner
                ? `<button class="btn btn-sm btn-danger delete-post-btn" data-postid="${post._id}" type="button">Delete</button>`
                : ''
            }
          </div>

          <p class="post-content">${escapeHtml(post.content)}</p>

          <div class="post-actions">
            <button class="btn btn-sm like-btn ${likedByMe ? 'btn-primary' : ''}" data-postid="${post._id}" type="button">
              ${likedByMe ? 'Liked' : 'Like'} (${(post.likes || []).length})
            </button>
            <span class="muted" style="align-self:center;">${(post.comments || []).length} comments</span>
          </div>

          <div class="comments-box">
            ${commentsHtml}
            <form class="comment-form" data-postid="${post._id}">
              <input
                type="text"
                class="comment-input"
                maxlength="300"
                placeholder="Write a comment..."
                required
              />
              <button type="submit" class="btn btn-sm">Reply</button>
            </form>
          </div>
        </article>
      `;
    })
    .join('');

  postsFeed.querySelectorAll('.username-link').forEach((btn) => {
    btn.addEventListener('click', () => openProfile(btn.dataset.userid));
  });

  postsFeed.querySelectorAll('.like-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleLikeToggle(btn.dataset.postid));
  });

  postsFeed.querySelectorAll('.delete-post-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleDeletePost(btn.dataset.postid));
  });

  postsFeed.querySelectorAll('.comment-form').forEach((form) => {
    form.addEventListener('submit', (e) => handleAddComment(e, form.dataset.postid));
  });
}

async function loadAppData() {
  try {
    const [users, posts] = await Promise.all([apiFetch('/users'), apiFetch('/posts')]);
    state.users = users;
    state.posts = posts;

    // Refresh currentUser follower/following counts from server list
    const freshMe = users.find((u) => u._id === state.currentUser._id);
    if (freshMe) {
      state.currentUser = { ...state.currentUser, ...freshMe };
      localStorage.setItem('user', JSON.stringify(state.currentUser));
    }

    renderSidebar();

    if (state.viewMode === 'profile' && state.profileUserId) {
      await renderProfileView(state.profileUserId);
    } else {
      profileBanner.classList.add('hidden');
      createPostForm.classList.remove('hidden');
      renderPosts(state.posts);
    }
  } catch (err) {
    if (err.message.includes('token')) {
      setAuth(null, null);
    } else {
      showToast(err.message);
    }
  }
}

async function renderProfileView(userId) {
  const { user, posts } = await apiFetch(`/users/${userId}`);
  const isMe = user._id === state.currentUser._id;
  const isFollowing = (state.currentUser.following || []).includes(user._id);

  createPostForm.classList.add('hidden');
  profileBanner.classList.remove('hidden');

  profileBanner.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:1rem;">
      <div>
        <h2>@${escapeHtml(user.username)}</h2>
        <p class="muted" style="margin-top:0.25rem;">${escapeHtml(user.bio || '')}</p>
        <div class="profile-stats">
          <span><strong>${posts.length}</strong> Posts</span>
          <span><strong>${(user.following || []).length}</strong> Following</span>
          <span><strong>${(user.followers || []).length}</strong> Followers</span>
        </div>
      </div>
      ${
        !isMe
          ? `<button id="bannerFollowBtn" class="btn btn-sm ${isFollowing ? '' : 'btn-primary'}" type="button">
               ${isFollowing ? 'Following' : 'Follow'}
             </button>`
          : ''
      }
    </div>
  `;

  const bannerFollowBtn = document.getElementById('bannerFollowBtn');
  if (bannerFollowBtn) {
    bannerFollowBtn.addEventListener('click', () => handleFollowToggle(user._id));
  }

  renderPosts(posts);
}

function openProfile(userId) {
  state.viewMode = 'profile';
  state.profileUserId = userId;
  feedViewBtn.classList.remove('active');
  myProfileViewBtn.classList.toggle('active', userId === state.currentUser._id);
  loadAppData();
}

function openFeed() {
  state.viewMode = 'feed';
  state.profileUserId = null;
  feedViewBtn.classList.add('active');
  myProfileViewBtn.classList.remove('active');
  loadAppData();
}

async function handleFollowToggle(targetUserId) {
  try {
    const res = await apiFetch(`/users/${targetUserId}/follow`, { method: 'POST' });
    state.currentUser.following = res.currentUserFollowing;
    localStorage.setItem('user', JSON.stringify(state.currentUser));
    showToast(res.following ? 'Followed user' : 'Unfollowed user');
    await loadAppData();
  } catch (err) {
    showToast(err.message);
  }
}

async function handleLikeToggle(postId) {
  try {
    await apiFetch(`/posts/${postId}/like`, { method: 'POST' });
    await loadAppData();
  } catch (err) {
    showToast(err.message);
  }
}

async function handleDeletePost(postId) {
  try {
    await apiFetch(`/posts/${postId}`, { method: 'DELETE' });
    showToast('Post deleted');
    await loadAppData();
  } catch (err) {
    showToast(err.message);
  }
}

async function handleAddComment(e, postId) {
  e.preventDefault();
  const input = e.target.querySelector('.comment-input');
  const text = input.value.trim();
  if (!text) return;

  try {
    await apiFetch(`/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    input.value = '';
    await loadAppData();
  } catch (err) {
    showToast(err.message);
  }
}

function renderLayout() {
  renderNavbar();
  if (state.token && state.currentUser) {
    authSection.classList.add('hidden');
    appSection.classList.remove('hidden');
    loadAppData();
  } else {
    appSection.classList.add('hidden');
    authSection.classList.remove('hidden');
    renderAuthForm();
  }
}

// Event Listeners
loginTab.addEventListener('click', () => {
  state.authMode = 'login';
  renderAuthForm();
});

registerTab.addEventListener('click', () => {
  state.authMode = 'register';
  renderAuthForm();
});

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('emailInput').value;
  const password = document.getElementById('passwordInput').value;
  const username = document.getElementById('usernameInput').value;
  const bio = document.getElementById('bioInput').value;

  try {
    const endpoint = state.authMode === 'register' ? '/auth/register' : '/auth/login';
    const payload =
      state.authMode === 'register' ? { username, email, password, bio } : { email, password };

    const data = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    setAuth(data.token, data.user);
    authForm.reset();
    showToast(`Welcome, ${data.user.username}!`);
  } catch (err) {
    showToast(err.message);
  }
});

postContentInput.addEventListener('input', () => {
  charCount.textContent = `${postContentInput.value.length} / 500`;
});

createPostForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const content = postContentInput.value.trim();
  if (!content) return;

  try {
    await apiFetch('/posts', {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
    postContentInput.value = '';
    charCount.textContent = '0 / 500';
    showToast('Post published');
    await loadAppData();
  } catch (err) {
    showToast(err.message);
  }
});

feedViewBtn.addEventListener('click', openFeed);
myProfileViewBtn.addEventListener('click', () => openProfile(state.currentUser._id));
logoBtn.addEventListener('click', () => {
  if (state.currentUser) openFeed();
});

// Init
renderLayout();