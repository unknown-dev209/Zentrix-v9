# ChatStream v2.0 - Implementation Guide

## Overview
This document provides a comprehensive guide to the new features and bug fixes implemented in ChatStream v2.0.

## Backend Changes Summary

### 1. Controllers Modified

#### chatController.js
New functions added:
- `editMessage(req, res)` - Edit message text
- `deleteMessageForMe(req, res)` - Delete message for current user only
- `archiveChat(req, res)` - Archive a private conversation
- `unarchiveChat(req, res)` - Unarchive a private conversation
- `archiveGroup(req, res)` - Archive a group
- `unarchiveGroup(req, res)` - Unarchive a group
- `setDisappearingTimer(req, res)` - Set auto-delete timer on message

Modified functions:
- `getMessages()` - Now filters deleted messages and blocked users
- `getConversations()` - Now filters blocked users and archived chats

#### statusController.js
New functions added:
- `addStoryComment(req, res)` - Add comment to a story
- `getStoryComments(req, res)` - Get all comments on a story
- `deleteStoryComment(req, res)` - Delete a comment (author or story owner only)
- `getStoryViewers(req, res)` - Get story viewers (owner only)

#### userController.js
Modified functions:
- `getAllUsers()` - Filters blocked users and hides phone numbers
- `searchUsers()` - Filters blocked users from search results
- `getUser()` - Returns 403 if user is blocked, hides phone numbers

#### groupController.js
Modified functions:
- `getGroups()` - Only returns groups user is a member of
- `getGroup()` - Verifies membership before returning group

### 2. Routes Modified

#### /api/chat
New endpoints:
```
PUT  /:id/edit                    - Edit message
POST /:id/delete-for-me           - Delete message for current user only
POST /archive-chat                - Archive a private conversation
POST /unarchive-chat              - Unarchive a private conversation
POST /archive-group               - Archive a group
POST /unarchive-group             - Unarchive a group
POST /disappear-timer             - Set auto-delete timer on message
```

#### /api/status
New endpoints:
```
POST /stories/:id/comments                - Add comment to story
GET  /stories/:storyId/comments           - Get all comments on story
DELETE /stories/:storyId/comments/:commentId - Delete a comment
GET  /stories/:storyId/viewers            - Get list of story viewers (owner only)
```

## Frontend Integration Guide

### 1. Message Context Menu Updates
Add these options to the message context menu:

```javascript
// Edit message
['✏ Edit', () => editMessage(msg), !isOut],

// Delete for me
['🗑 Delete for me', () => deleteMessageForMe(msg), true],

// Delete for everyone (existing)
['🗑 Delete', () => deleteMessage(msg), isOut],
```

### 2. Archive Functionality
Add archive/unarchive buttons to chat and group items:

```javascript
// In renderChatList()
const archiveBtn = `<button onclick="App.archiveChat('${conv.userId}')">Archive</button>`;

// In renderGroupList()
const archiveBtn = `<button onclick="App.archiveGroup('${g.id}')">Archive</button>`;
```

### 3. Disappearing Messages
Add UI to set disappearing timer:

```javascript
// Add timer selector to message composer
const timerOptions = [
  { label: 'None', value: 0 },
  { label: '5 seconds', value: 5 },
  { label: '30 seconds', value: 30 },
  { label: '1 minute', value: 60 },
  { label: '1 hour', value: 3600 },
];

// When sending message with timer
socket.emit('send_message', { ...payload, disappearTimer: selectedTimer });
```

### 4. Status Comments
Add comment section below story viewer:

```javascript
// In viewStory() or story viewer modal
const commentsSection = `
  <div class="story-comments">
    <div class="comments-list" id="story-comments-list"></div>
    <div class="comment-input">
      <input type="text" id="comment-text" placeholder="Add a comment..."/>
      <button onclick="App.addStoryComment()">Send</button>
    </div>
  </div>
`;

// Load comments
const comments = await apiFetch(`/status/stories/${storyId}/comments`);
```

### 5. Status View Count
Add view count display (only for story owner):

```javascript
// In story viewer header
if (story.userId === me.id) {
  const viewers = await apiFetch(`/status/stories/${story.id}/viewers`);
  displayViewCount(viewers.length);
  
  // Optional: show viewer list on click
  const viewersList = viewers.map(v => v.username).join(', ');
}
```

### 6. Message Edit Indicator
Show "(edited)" indicator on edited messages:

```javascript
// In appendMessage()
if (msg.edited) {
  html += `<span class="msg-edited">(edited)</span>`;
}
```

### 7. Blocked User Handling
Update search and user list to handle blocked users:

```javascript
// In onSearch()
const results = allUsers.filter(u => 
  u.username.toLowerCase().includes(q.toLowerCase()) && 
  u.id !== me.id
);

// Already filtered by backend, but frontend can also filter
```

## API Usage Examples

### Editing a Message
```javascript
const editMessage = async (msgId, newText) => {
  try {
    await apiFetch(`/chat/${msgId}/edit`, {
      method: 'PUT',
      body: JSON.stringify({ text: newText }),
      headers: { 'Content-Type': 'application/json' }
    });
    toast('Message edited');
  } catch (e) {
    toast('Error: ' + e.message);
  }
};
```

### Archiving a Chat
```javascript
const archiveChat = async (userId) => {
  try {
    await apiFetch('/chat/archive-chat', {
      method: 'POST',
      body: JSON.stringify({ userId })
    });
    toast('Chat archived');
    await loadConversations();
    renderChatList();
  } catch (e) {
    toast('Error: ' + e.message);
  }
};
```

### Adding a Story Comment
```javascript
const addStoryComment = async (storyId, text) => {
  try {
    const comment = await apiFetch('/status/stories/' + storyId + '/comments', {
      method: 'POST',
      body: JSON.stringify({ storyId, text })
    });
    toast('Comment added');
    loadStoryComments(storyId);
  } catch (e) {
    toast('Error: ' + e.message);
  }
};
```

### Getting Story Viewers (Owner Only)
```javascript
const getStoryViewers = async (storyId) => {
  try {
    const viewers = await apiFetch(`/status/stories/${storyId}/viewers`);
    console.log('Story viewers:', viewers);
    // Display viewers list
  } catch (e) {
    console.error('Error:', e.message);
  }
};
```

## Database Schema Changes

### User Document
```javascript
{
  id: "...",
  username: "...",
  email: "...",
  phone: "...", // NOT sent to other users
  password: "...",
  avatar: "...",
  bio: "...",
  status: "Online|Offline",
  blockedUsers: ["userId1", "userId2"], // NEW
  archivedChats: ["userId1", "userId2"], // NEW
  archivedGroups: ["groupId1", "groupId2"], // NEW
  deletedMessages: ["msgId1", "msgId2"], // NEW
  starredMessages: ["msgId1", "msgId2"],
  settings: {
    notifications: true,
    readReceipts: true,
    lastSeenVisible: "everyone|contacts|nobody",
    profilePhotoVisible: "everyone|contacts|nobody",
    statusVisible: "everyone|contacts|nobody",
    // ... other settings
  }
}
```

### Message Document
```javascript
{
  id: "...",
  senderId: "...",
  senderName: "...",
  receiverId: "...", // for private messages
  groupId: "...", // for group messages
  text: "...",
  mediaUrl: "...",
  mediaType: "image|video|document",
  voiceUrl: "...",
  voiceDuration: "0:30",
  status: "sent|delivered|read",
  deleted: false,
  edited: false, // NEW
  editedAt: "2024-03-24T12:00:00Z", // NEW
  disappearTimer: 60, // NEW (seconds)
  disappearAt: "2024-03-24T12:01:00Z", // NEW
  reactions: { "😂": ["userId1"], "❤️": ["userId2"] },
  replyTo: "msgId",
  createdAt: "2024-03-24T12:00:00Z",
  updatedAt: "2024-03-24T12:00:00Z"
}
```

### Story Document
```javascript
{
  id: "...",
  userId: "...",
  username: "...",
  mediaUrl: "...",
  mediaType: "text|photo|video",
  text: "...",
  bgColor: "#6C3EF4",
  views: ["userId1", "userId2"],
  comments: [ // NEW
    {
      id: "...",
      userId: "...",
      username: "...",
      avatar: "...",
      text: "Great status!",
      createdAt: "2024-03-24T12:00:00Z"
    }
  ],
  expiresAt: "2024-03-25T12:00:00Z",
  createdAt: "2024-03-24T12:00:00Z"
}
```

## Security Considerations

1. **Authentication**: All endpoints require valid JWT token
2. **Authorization**: 
   - Users can only see their own archived chats/groups
   - Users can only edit/delete their own messages
   - Only story owner can see viewers
   - Only comment author or story owner can delete comments
3. **Privacy**:
   - Phone numbers never exposed to other users
   - Blocked users cannot see messages or appear in search
   - Private messages only visible to sender and receiver
   - Groups only visible to members

## Testing Recommendations

1. **Unit Tests**: Test each new endpoint in isolation
2. **Integration Tests**: Test workflows like:
   - Create group → Add member → Send message → Archive group
   - Send message → Edit → Delete for me → Verify hidden
   - Post story → Add comment → View comment → Delete comment
3. **Security Tests**: Verify:
   - Blocked users cannot see messages
   - Non-members cannot access group messages
   - Non-owners cannot see story viewers
   - Phone numbers not exposed

## Deployment Notes

1. No database migration needed - JSON storage auto-handles new fields
2. Existing data will work with new code (uses || [] defaults)
3. Backward compatible - old messages without new fields still work
4. No breaking changes to existing endpoints

## Future Enhancements

1. Video editing tools (crop, trim, markers)
2. Message reactions improvements
3. Group video calls
4. Message search
5. Chat backup/export
6. End-to-end encryption
