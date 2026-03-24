# ChatStream v2.0 - Major Updates & Bug Fixes

## Phase 1: Core Bug Fixes & Feature Implementations

### 1. **Group Creation & Management**
- ✅ Fixed group creation to properly initialize with creator as admin and member
- ✅ Updated `getGroups()` to only return groups the user is a member of
- ✅ Added membership verification in `getGroup()` to prevent unauthorized access
- ✅ Groups are now private - only members can see them

### 2. **Chat Opening & Message Loading**
- ✅ Fixed message filtering to exclude deleted messages from the user's view
- ✅ Added blocked user filtering - blocked users' messages are hidden
- ✅ Implemented "delete for me" functionality - messages deleted only for the current user
- ✅ Added archive status tracking for conversations

### 3. **Status Comments**
- ✅ Added `addStoryComment()` endpoint to post comments on stories
- ✅ Added `getStoryComments()` endpoint to retrieve all comments on a story
- ✅ Added `deleteStoryComment()` endpoint with proper authorization (commenter or story owner can delete)
- ✅ Comments include user info: userId, username, avatar, timestamp

### 4. **Status View Privacy**
- ✅ Added `getStoryViewers()` endpoint - only story owner can see who viewed their story
- ✅ Returns viewer list with username and avatar
- ✅ Prevents non-owners from accessing viewer information

### 5. **Contact Blocking**
- ✅ Updated `getAllUsers()` to filter out blocked users
- ✅ Updated `searchUsers()` to exclude blocked users from search results
- ✅ Updated `getUser()` to return 403 error if user is blocked
- ✅ Updated `getMessages()` to return 403 error if trying to message a blocked user
- ✅ Updated `getConversations()` to hide conversations with blocked users

### 6. **Privacy & Identity Features**

#### User Numbers Privacy
- ✅ Phone numbers are now excluded from `getAllUsers()` and `getUser()` responses
- ✅ Phone numbers are never sent to other users
- ✅ Only the user themselves can see their own phone number in settings

#### Unique Usernames
- ✅ Already enforced at registration - duplicate usernames are rejected
- ✅ Username change validation prevents taking already-used usernames
- ✅ Usernames are case-sensitive for uniqueness

#### Private Chats & Groups
- ✅ Private messages only visible to sender and receiver
- ✅ Blocked users cannot see your messages
- ✅ Groups only visible to members
- ✅ Non-members cannot access group messages

#### User Search by Username
- ✅ `searchUsers()` endpoint filters users by username (case-insensitive)
- ✅ Blocked users excluded from search results
- ✅ Frontend already has search UI in place

### 7. **Message Features**

#### Archive Chats & Groups
- ✅ `archiveChat()` - archive a private conversation
- ✅ `unarchiveChat()` - restore archived conversation
- ✅ `archiveGroup()` - archive a group
- ✅ `unarchiveGroup()` - restore archived group
- ✅ Archived status returned in conversation/group lists

#### Disappearing Messages
- ✅ `setDisappearingTimer()` - set auto-delete timer on messages
- ✅ Stores `disappearTimer` (in seconds) and `disappearAt` (ISO timestamp)
- ✅ Frontend can implement UI to auto-delete after timer expires

#### Message Editing
- ✅ `editMessage()` - edit text of own messages
- ✅ Marks message as `edited: true` and stores `editedAt` timestamp
- ✅ Cannot edit deleted messages
- ✅ Only message sender can edit

#### Delete Messages
- ✅ `deleteMessage()` - delete for everyone (existing feature, enhanced)
- ✅ `deleteMessageForMe()` - delete only for current user
- ✅ Deleted messages hidden from user's view but visible to others

### 8. **New API Endpoints**

#### Chat Routes (`/api/chat`)
```
PUT  /:id/edit                    - Edit message
POST /:id/delete-for-me           - Delete message for current user only
POST /archive-chat                - Archive a private conversation
POST /unarchive-chat              - Unarchive a private conversation
POST /archive-group               - Archive a group
POST /unarchive-group             - Unarchive a group
POST /disappear-timer             - Set auto-delete timer on message
```

#### Status Routes (`/api/status`)
```
POST /stories/:id/comments                - Add comment to story
GET  /stories/:storyId/comments           - Get all comments on story
DELETE /stories/:storyId/comments/:commentId - Delete a comment
GET  /stories/:storyId/viewers            - Get list of story viewers (owner only)
```

### 9. **Database Schema Updates**

#### User Model (additions)
- `blockedUsers[]` - array of blocked user IDs
- `archivedChats[]` - array of archived conversation user IDs
- `archivedGroups[]` - array of archived group IDs
- `deletedMessages[]` - array of message IDs deleted for this user
- `settings.profilePhotoVisible` - privacy setting for avatar
- `settings.statusVisible` - privacy setting for status

#### Message Model (additions)
- `edited: boolean` - whether message was edited
- `editedAt: ISO timestamp` - when message was edited
- `disappearTimer: number` - auto-delete timer in seconds
- `disappearAt: ISO timestamp` - when message should auto-delete

#### Story/Status Model (additions)
- `comments[]` - array of comment objects
  - `id, userId, username, avatar, text, createdAt`
- `views[]` - array of user IDs who viewed (already exists)

#### Group Model (additions)
- `archived: boolean` - whether group is archived for current user (computed)

## Phase 2-5: Video Editing Tools (Pending)

The following features are planned but not yet implemented:
- Video cropping tool
- Video shortening/trimming
- Marker/annotation tool for videos
- These will require frontend UI and backend video processing

## Implementation Notes

### Security
- All endpoints require authentication via JWT token
- Blocked user checks prevent message access
- Group membership verification prevents unauthorized access
- Only story owner can see viewers
- Only comment author or story owner can delete comments

### Data Integrity
- Deleted messages are soft-deleted (marked as deleted, not removed)
- Archived chats/groups are not deleted, just hidden
- User privacy settings are respected in all endpoints
- Phone numbers never exposed to other users

### Frontend Integration Required
- Update message context menu to include "Edit" and "Delete for me"
- Add archive/unarchive buttons to chat and group items
- Add disappearing message timer UI
- Add status comment section below each story
- Add "View Count" display (only for story owner)
- Add message edit indicator (e.g., "(edited)")
- Update conversation list to show archived status
- Implement video editing tools UI

## Testing Checklist

- [ ] Create group and verify only members can see it
- [ ] Block a user and verify they don't appear in search
- [ ] Try to message a blocked user - should get 403 error
- [ ] Archive a chat and verify it's marked as archived
- [ ] Edit a message and verify edit timestamp is stored
- [ ] Delete message for me and verify it's hidden from my view
- [ ] Post story and add comments
- [ ] View story and verify viewers list is hidden from non-owner
- [ ] Set disappearing timer on message
- [ ] Verify phone numbers are not visible to other users

## Migration Notes

If upgrading from previous version:
1. Existing users will have empty arrays for new fields (handled by || [] defaults)
2. Existing messages won't have edit/disappear data (optional fields)
3. Existing stories won't have comments (handled by || [] defaults)
4. No database migration needed - JSON storage handles new fields automatically
