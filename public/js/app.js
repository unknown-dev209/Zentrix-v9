/* ═══════════════════════════════════════════════
   ChatStream v2.0 — Full Client App
   ═══════════════════════════════════════════════ */
const App = (() => {
  // ── State ──────────────────────────────────────
  let token = null, me = null, socket = null;
  let currentChat = null; // {type:'private'|'group'|'global', id, name, avatar}
  let groups = [], conversations = [], allUsers = [], stories = [];
  let typingTimer = null, isTyping = false;
  let mediaRecorder = null, audioChunks = [], recInterval = null, recSeconds = 0;
  let replyTo = null;
  let storyBgColor = '#6C3EF4', storyMediaFile = null, storyTab = 'text';
  let storyIndex = 0, storyUserIndex = 0, storyGroups = [], storyTimer = null;
  let peerConn = null, localStream = null, callTarget = null, callType = null;
  let callTimerInterval = null, callSeconds = 0;
  let isMuted = false, isCamOff = false;
  let enterToSend = true;
  let attachMenuOpen = false;

  const API = '/api';
  const EMOJIS = ['😀','😂','😍','🥰','😎','🤔','😅','🤣','❤️','🔥','👍','👎','🎉','😭','😊','😘','🤗','😏','😒','🙄','😤','🥺','😢','😱','🤮','💀','👀','🫶','💪','🤝','🙏','✨','💯','🎯','🚀','💫','⭐','🌟','💥','🎊'];
  const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

  // ── Helpers ─────────────────────────────────────
  const $  = id => document.getElementById(id);
  const q  = sel => document.querySelector(sel);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const fmt = ms => { const d = new Date(ms); return d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}); };
  const fmtDate = ms => { const d = new Date(ms), now = new Date(); const diff = now - d; if (diff < 864e5) return d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}); if (diff < 6048e5) return d.toLocaleDateString([],{weekday:'short'}); return d.toLocaleDateString(); };
  const initials = name => (name||'?').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
  const toast = (msg, dur=2800) => { const t=$('toast'); t.textContent=msg; t.style.display='block'; clearTimeout(t._t); t._t=setTimeout(()=>t.style.display='none',dur); };
  const closeAllMenus = () => { $('chat-menu').style.display='none'; $('attach-menu').style.display='none'; $('emoji-picker').style.display='none'; attachMenuOpen=false; document.querySelectorAll('.msg-ctx-menu,.reaction-picker').forEach(e=>e.remove()); };

  const apiFetch = async (path, opts={}) => {
    const res = await fetch(API+path, { ...opts, headers: { 'Content-Type':'application/json', ...(token?{Authorization:'Bearer '+token}:{}), ...(opts.headers||{}) } });
    const data = await res.json().catch(()=>({}));
    if (!res.ok) throw new Error(data.message || 'Error');
    return data;
  };

  const uploadFile = async (file, type='media') => {
    const fd = new FormData(); fd.append('file', file);
    const res = await fetch(`${API}/upload/${type}`, { method:'POST', headers:{Authorization:'Bearer '+token}, body:fd });
    const data = await res.json(); if (!res.ok) throw new Error(data.message);
    return data.url;
  };

  const avatarHtml = (name, avatarUrl, size='') => {
    if (avatarUrl) return `<img src="${avatarUrl}" alt="${name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%"/>`;
    return initials(name);
  };

  // ── Auth ─────────────────────────────────────────
  const showAuthTab = (tab, btn) => {
    document.querySelectorAll('.auth-tab').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    $('auth-login').style.display = tab==='login'?'':'none';
    $('auth-register').style.display = tab==='register'?'':'none';
  };

  const togglePwd = (id, btn) => {
    const inp = $(id); inp.type = inp.type==='password'?'text':'password';
    btn.textContent = inp.type==='password'?'👁':'🙈';
  };

  const login = async () => {
    const username=$('l-user').value.trim(), password=$('l-pass').value;
    if (!username||!password) return toast('Please fill all fields');
    try {
      const data = await apiFetch('/auth/login',{method:'POST',body:JSON.stringify({username,password})});
      token=data.token; me=data.user;
      localStorage.setItem('cs_token',token);
      initApp();
    } catch(e) { toast('❌ '+e.message); }
  };

  const register = async () => {
    const username=$('r-user').value.trim(), password=$('r-pass').value, email=$('r-email').value.trim(), phone=$('r-phone').value.trim();
    if (!username||!password) return toast('Username and password required');
    if (password.length<6) return toast('Password must be at least 6 characters');
    try {
      const data = await apiFetch('/auth/register',{method:'POST',body:JSON.stringify({username,password,email,phone})});
      token=data.token; me=data.user;
      localStorage.setItem('cs_token',token);
      initApp();
    } catch(e) { toast('❌ '+e.message); }
  };

  const logout = () => {
    localStorage.removeItem('cs_token');
    if (socket) socket.disconnect();
    token=null; me=null; socket=null; currentChat=null;
    $('app').style.display='none'; $('auth-screen').style.display='flex';
    closeSettings();
  };

  const deleteAccount = async () => {
    if (!confirm('Are you sure? This cannot be undone.')) return;
    try { await apiFetch('/auth/account',{method:'DELETE'}); logout(); } catch(e) { toast('❌ '+e.message); }
  };

  // ── Init ─────────────────────────────────────────
  const initApp = async () => {
    $('auth-screen').style.display='none';
    $('app').style.display='flex';
    buildEmojiGrid();
    updateMyAvatar();
    applySettings();
    await Promise.all([loadConversations(), loadGroups(), loadStories(), loadAllUsers()]);
    renderChatList();
    renderGroupList();
    renderStoriesList();
    initSocket();
    handleMobile();
  };

  const updateMyAvatar = () => {
    const av=$('my-avatar-btn');
    if (me.avatar) av.innerHTML=`<img src="${me.avatar}" alt="${me.username}"/>`;
    else av.textContent=initials(me.username);
  };

  const applySettings = () => {
    const s = me.settings||{};
    if (s.theme==='light') { document.body.classList.remove('dark'); document.body.classList.add('light'); }
    enterToSend = s.enterToSend !== false;
    if (s.fontSize) { document.body.classList.remove('font-small','font-medium','font-large'); document.body.classList.add('font-'+s.fontSize); }
    if (s.wallpaper && s.wallpaper!=='default' && s.wallpaper!=='none') { document.body.classList.remove('wallpaper-dots','wallpaper-waves'); document.body.classList.add('wallpaper-'+s.wallpaper); }
  };

  const handleMobile = () => {
    if (window.innerWidth <= 768) { $('sidebar').classList.remove('hidden'); }
  };

  // ── Socket ────────────────────────────────────────
  const initSocket = () => {
    socket = io();
    socket.emit('register_user', me.id);

    socket.on('receive_message', msg => {
      if (!currentChat) return;
      const inCurrent = (currentChat.type==='global' && !msg.groupId && !msg.receiverId) ||
        (currentChat.type==='group' && msg.groupId===currentChat.id) ||
        (currentChat.type==='private' && ((msg.senderId===currentChat.id && msg.receiverId===me.id)||(msg.senderId===me.id && msg.receiverId===currentChat.id)));
      if (inCurrent) { appendMessage(msg); scrollBottom(); if (msg.senderId!==me.id) markRead(msg); }
      updateConvPreview(msg);
      if (msg.senderId!==me.id && (me.settings||{}).notifications!==false) playNotifSound();
    });

    socket.on('msg_status', ({id,status}) => {
      const el = document.querySelector(`.msg-bubble[data-id="${id}"] .msg-status`);
      if (el) { el.className=`msg-status ${status}`; el.textContent = status==='read'?'✓✓':status==='delivered'?'✓✓':'✓'; }
    });

    socket.on('msg_deleted', ({id}) => {
      const b = document.querySelector(`.msg-bubble[data-id="${id}"]`);
      if (b) { b.classList.add('deleted'); b.querySelector('.msg-text')?b.querySelector('.msg-text').textContent='This message was deleted':null; const media=b.querySelector('.msg-media'); if(media) media.remove(); }
    });

    socket.on('reaction', ({id,reactions}) => {
      const b = document.querySelector(`.msg-bubble[data-id="${id}"]`);
      if (b) { let rw = b.querySelector('.msg-reactions'); if(!rw){rw=el('div','msg-reactions');b.appendChild(rw);} renderReactions(rw,reactions,id); }
    });

    socket.on('typing', d => {
      if (!currentChat) return;
      const mine = currentChat.type==='private'&&d.senderId===currentChat.id||currentChat.type==='group'&&d.groupId===currentChat.id||currentChat.type==='global';
      if (mine) { $('typing-bar').style.display='flex'; $('typing-text').textContent=`${d.senderName} is typing…`; }
    });
    socket.on('stop_typing', () => { $('typing-bar').style.display='none'; });

    socket.on('presence', ({userId,online,lastSeen}) => {
      if (currentChat && currentChat.id===userId) {
        $('chat-hdr-sub').textContent = online ? 'Online' : (lastSeen?'Last seen '+fmtDate(new Date(lastSeen)):'Offline');
      }
      const dot = document.querySelector(`.chat-item[data-id="${userId}"] .online-dot`);
      if (dot) dot.style.background = online ? 'var(--success)' : 'var(--text-muted)';
    });

    socket.on('new_story', () => { loadStories().then(renderStoriesList); });

    // WebRTC
    socket.on('call_ringing', () => { $('call-type-inc')&&($('call-type-inc').textContent='Calling…'); });
    socket.on('call_error', ({message}) => { toast('📵 '+message); endCall(); });
    socket.on('incoming_call', async ({from,fromName,callType:ct,offer}) => {
      callTarget = from; callType = ct;
      const u = allUsers.find(u=>u.id===from)||{};
      $('call-avatar-inc').innerHTML = avatarHtml(fromName, u.avatar);
      $('call-name-inc').textContent = fromName;
      $('call-type-inc').textContent = (ct==='video'?'📹 Incoming video call':'📞 Incoming voice call');
      $('modal-incoming-call').style.display='flex';
      socket._pendingOffer = offer;
    });
    socket.on('call_answered', async ({answer}) => {
      if (peerConn) await peerConn.setRemoteDescription(new RTCSessionDescription(answer));
    });
    socket.on('call_rejected', () => { toast('📵 Call declined'); endCall(); });
    socket.on('call_ended',   () => { toast('📵 Call ended'); endCall(); });
    socket.on('ice_candidate', async ({candidate}) => {
      if (peerConn && candidate) { try { await peerConn.addIceCandidate(new RTCIceCandidate(candidate)); } catch{} }
    });
  };

  const markRead = (msg) => {
    const col = currentChat.type==='group'?'messages':'private_messages';
    socket.emit('msg_read',{id:msg.id,col,senderId:msg.senderId});
  };

  const playNotifSound = () => {
    try { const ctx=new AudioContext(); const osc=ctx.createOscillator(); const g=ctx.createGain(); osc.connect(g); g.connect(ctx.destination); osc.frequency.value=880; g.gain.setValueAtTime(.1,ctx.currentTime); g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.3); osc.start(); osc.stop(ctx.currentTime+.3); } catch{}
  };

  const updateConvPreview = (msg) => {
    if (!msg.receiverId && !msg.groupId) return;
    loadConversations().then(renderChatList);
  };

  // ── Data loading ──────────────────────────────────
  const loadConversations = async () => { try { conversations = await apiFetch('/chat/conversations'); } catch{} };
  const loadGroups = async () => { try { groups = await apiFetch('/groups'); } catch{} };
  const loadAllUsers = async () => { try { allUsers = await apiFetch('/users'); } catch{} };
  const loadStories = async () => { try { stories = await apiFetch('/status/stories'); } catch{} };

  // ── Render sidebar ────────────────────────────────
  const switchTab = (tab, btn) => {
    document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-pane').forEach(p=>p.classList.remove('active'));
    $('tab-'+tab).classList.add('active');
  };

  const renderChatList = () => {
    const list = $('chat-list'); list.innerHTML='';
    // Global chat
    const globalItem = el('div','chat-item');
    globalItem.dataset.id='global';
    globalItem.innerHTML=`
      <div class="chat-item-avatar" style="background:linear-gradient(135deg,#0E3A5C,var(--primary))">🌐</div>
      <div class="chat-item-info"><div class="chat-name">Global Chat</div><div class="chat-preview">Everyone can join</div></div>`;
    globalItem.onclick=()=>openChat({type:'global',id:'global',name:'Global Chat',avatar:null});
    list.appendChild(globalItem);
    // DM conversations
    for (const conv of conversations) {
      const u = allUsers.find(u=>u.id===conv.userId)||conv;
      const item = el('div','chat-item'); item.dataset.id=conv.userId;
      item.innerHTML=`
        <div class="chat-item-avatar">${conv.avatar?`<img src="${conv.avatar}" alt="${conv.username}"/>`:''}
          ${!conv.avatar?initials(conv.username):''}
          <div class="online-dot" style="background:${conv.status==='Online'?'var(--success)':'var(--text-muted)'}"></div>
        </div>
        <div class="chat-item-info">
          <div class="chat-name">${conv.username}</div>
          <div class="chat-preview">${conv.lastMessage?.deleted?'🚫 Message deleted':conv.lastMessage?.voiceUrl?'🎤 Voice note':conv.lastMessage?.mediaUrl?'📎 Attachment':conv.lastMessage?.text||''}</div>
        </div>
        <div class="chat-meta">
          <div class="chat-time">${conv.lastMessage?fmtDate(conv.lastMessage.createdAt):''}</div>
          ${conv.unreadCount>0?`<div class="unread-badge">${conv.unreadCount}</div>`:''}
        </div>`;
      item.onclick=()=>openChat({type:'private',id:conv.userId,name:conv.username,avatar:conv.avatar,status:conv.status,lastSeen:conv.lastSeen});
      list.appendChild(item);
    }
  };

  const renderGroupList = () => {
    const list = $('group-list'); list.innerHTML='';
    for (const g of groups) {
      const item = el('div','chat-item'); item.dataset.id=g.id;
      const isMember = g.members.includes(me.id);
      item.innerHTML=`
        <div class="chat-item-avatar">${g.avatar?`<img src="${g.avatar}"/>`:''}${!g.avatar?initials(g.name):''}</div>
        <div class="chat-item-info"><div class="chat-name">${g.name}</div><div class="chat-preview">${g.description||g.members.length+' members'}</div></div>
        <div class="chat-meta">${!isMember?`<button class="unread-badge" style="cursor:pointer;font-size:.7rem;width:auto;padding:0 6px;border:none;background:var(--primary);color:#000;border-radius:10px;font-weight:700" onclick="event.stopPropagation();App.joinGroup('${g.id}')">Join</button>`:''}</div>`;
      item.onclick=()=>openChat({type:'group',id:g.id,name:g.name,avatar:g.avatar});
      list.appendChild(item);
    }
  };

  const renderStoriesList = () => {
    const list = $('stories-list'); list.innerHTML='';
    storyGroups = stories;
    for (const sg of stories) {
      const item = el('div','story-item');
      item.innerHTML=`
        <div class="story-av-ring"><div class="story-av-inner">${initials(sg.username)}</div></div>
        <div class="chat-item-info">
          <div class="chat-name">${sg.username}</div>
          <div class="chat-preview">${sg.stories.length} update${sg.stories.length!==1?'s':''}</div>
        </div>`;
      const idx = stories.indexOf(sg);
      item.onclick=()=>viewStory(idx, 0);
      list.appendChild(item);
    }
  };

  // ── Open Chat ─────────────────────────────────────
  const openChat = async (chat) => {
    closeAllMenus();
    currentChat = chat;
    document.querySelectorAll('.chat-item').forEach(i=>i.classList.remove('active'));
    const active = document.querySelector(`.chat-item[data-id="${chat.id}"]`);
    if (active) active.classList.add('active');
    $('welcome-state').style.display='none';
    $('chat-view').style.display='flex';

    // Header
    const hdrAv = $('chat-hdr-avatar');
    hdrAv.innerHTML = chat.avatar?`<img src="${chat.avatar}" alt="${chat.name}"/>`:initials(chat.name);
    $('chat-hdr-name').textContent = chat.name;

    if (chat.type==='private') {
      const u = allUsers.find(u=>u.id===chat.id);
      $('chat-hdr-sub').textContent = u?.status==='Online'?'Online':(u?.lastSeen?'Last seen '+fmtDate(new Date(u.lastSeen)):'Offline');
      $('btn-voice-call').style.display=''; $('btn-video-call').style.display='';
    } else if (chat.type==='group') {
      const g = groups.find(g=>g.id===chat.id);
      $('chat-hdr-sub').textContent = g?g.members.length+' members':'Group';
      socket.emit('join_room', chat.id);
      $('btn-voice-call').style.display='none'; $('btn-video-call').style.display='none';
    } else {
      $('chat-hdr-sub').textContent='Everyone online';
      $('btn-voice-call').style.display='none'; $('btn-video-call').style.display='none';
    }

    $('msgs-inner').innerHTML='<div style="text-align:center;padding:2rem;color:var(--text-muted);font-size:.85rem">Loading messages…</div>';
    $('typing-bar').style.display='none';
    cancelReply();

    if (window.innerWidth<=768) { $('sidebar').classList.add('hidden'); }

    await loadMessages();
  };

  const closeChat = () => {
    currentChat=null;
    $('chat-view').style.display='none';
    $('welcome-state').style.display='flex';
    document.querySelectorAll('.chat-item').forEach(i=>i.classList.remove('active'));
    if (window.innerWidth<=768) $('sidebar').classList.remove('hidden');
  };

  const loadMessages = async () => {
    if (!currentChat) return;
    try {
      let msgs;
      if (currentChat.type==='global') msgs = await apiFetch('/chat?');
      else if (currentChat.type==='group') msgs = await apiFetch('/chat?groupId='+currentChat.id);
      else msgs = await apiFetch('/chat?userId='+currentChat.id);
      $('msgs-inner').innerHTML='';
      let lastDate = null;
      for (const msg of msgs) {
        const d = new Date(msg.createdAt||msg.timestamp||Date.now()).toDateString();
        if (d!==lastDate) { const div=el('div','date-divider'); div.innerHTML=`<span>${d===new Date().toDateString()?'Today':d}</span>`; $('msgs-inner').appendChild(div); lastDate=d; }
        appendMessage(msg);
      }
      scrollBottom();
    } catch(e) { $('msgs-inner').innerHTML='<div style="text-align:center;padding:2rem;color:var(--danger)">Failed to load messages</div>'; }
  };

  const appendMessage = (msg) => {
    const isOut = msg.senderId === me.id;
    const wrap = el('div','msg-bubble-wrap '+(isOut?'out':'in'));
    const bubble = el('div','msg-bubble '+(isOut?'out':'in')+(msg.deleted?' deleted':''));
    bubble.dataset.id = msg.id;

    let html='';
    if (currentChat?.type==='group' && !isOut) html+=`<div class="msg-sender-name">${msg.senderName||'Unknown'}</div>`;
    if (msg.replyTo) {
      const orig = findMsg(msg.replyTo);
      html+=`<div class="reply-bubble" onclick="scrollToMsg('${msg.replyTo}')"><strong>${orig?.senderName||'Message'}</strong>${orig?.text||'📎 Media'}</div>`;
    }
    if (msg.deleted) { html+='<em>This message was deleted</em>'; }
    else {
      if (msg.voiceUrl) html+=renderVoiceNote(msg);
      else if (msg.mediaUrl) html+=renderMedia(msg);
      if (msg.text && !msg.deleted) html+=`<div class="msg-text">${escapeHtml(msg.text)}</div>`;
    }
    html+=`<div class="msg-time">${fmt(new Date(msg.createdAt||msg.timestamp||Date.now()))}`;
    if (isOut) html+=`<span class="msg-status ${msg.status||'sent'}">${msg.status==='read'?'✓✓':msg.status==='delivered'?'✓✓':'✓'}</span>`;
    html+='</div>';

    bubble.innerHTML=html;

    // Reactions
    if (msg.reactions && Object.keys(msg.reactions).length) {
      const rw=el('div','msg-reactions'); renderReactions(rw,msg.reactions,msg.id); bubble.appendChild(rw);
    }

    // Context menu on long press / right click
    bubble.addEventListener('contextmenu', e => { e.preventDefault(); showMsgCtxMenu(e, msg, bubble, isOut); });
    bubble.addEventListener('touchstart', e => { bubble._longPress=setTimeout(()=>showMsgCtxMenu(e.touches[0], msg, bubble, isOut), 600); });
    bubble.addEventListener('touchend',   () => clearTimeout(bubble._longPress));

    wrap.appendChild(bubble);
    $('msgs-inner').appendChild(wrap);
  };

  const renderVoiceNote = (msg) => {
    const bars = Array.from({length:20},(_,i)=>`<span style="height:${8+Math.sin(i*.8)*8}px"></span>`).join('');
    return `<div class="voice-note">
      <button class="voice-play-btn" onclick="App.playVoice('${msg.voiceUrl}',this)">▶</button>
      <div class="voice-waveform">${bars}</div>
      <span class="voice-duration">${msg.voiceDuration||'0:00'}</span>
    </div>`;
  };

  const renderMedia = (msg) => {
    const url=msg.mediaUrl; const type=msg.mediaType||'';
    if (type.startsWith('video')||url.match(/\.(mp4|webm|ogg)$/i))
      return `<div class="msg-media"><video src="${url}" controls class="msg-media-el"></video></div>`;
    if (type.startsWith('image')||url.match(/\.(jpg|jpeg|png|gif|webp)$/i))
      return `<div class="msg-media"><img src="${url}" onclick="App.openImage('${url}')" alt="image"/></div>`;
    const name=url.split('/').pop();
    return `<div class="msg-doc">📄 <a href="${url}" target="_blank" download>${name}</a></div>`;
  };

  const renderReactions = (wrap, reactions, msgId) => {
    wrap.innerHTML='';
    for (const [emoji,users] of Object.entries(reactions)) {
      if (!users.length) continue;
      const pill=el('span','reaction-pill'); pill.innerHTML=`${emoji}<span>${users.length}</span>`;
      pill.onclick=()=>reactToMsg(msgId, emoji);
      wrap.appendChild(pill);
    }
    // add reaction btn
    const add=el('span','reaction-pill'); add.innerHTML='😊 +'; add.onclick=(e)=>showReactionPicker(e,msgId);
    wrap.appendChild(add);
  };

  const findMsg = (id) => { return document.querySelector(`.msg-bubble[data-id="${id}"]`)?._msgData; };

  const showMsgCtxMenu = (e, msg, bubble, isOut) => {
    closeAllMenus();
    const menu = el('div','msg-ctx-menu');
    const acts = [
      ['↩ Reply',    ()=>setReply(msg)],
      ['😊 React',   ()=>showReactionPicker({clientX:e.clientX,clientY:e.clientY},msg.id)],
      ['⭐ Star',    ()=>starMessage(msg.id)],
      ['📋 Copy',    ()=>navigator.clipboard.writeText(msg.text||'')],
    ];
    if (isOut) acts.push(['🗑 Delete', ()=>deleteMessage(msg), true]);
    for (const [label,fn,danger] of acts) {
      const b=el('button',''); b.textContent=label; if(danger)b.classList.add('danger');
      b.onclick=()=>{fn();menu.remove();}; menu.appendChild(b);
    }
    menu.style.position='fixed'; menu.style.left=Math.min(e.clientX,window.innerWidth-170)+'px'; menu.style.top=Math.min(e.clientY,window.innerHeight-200)+'px';
    document.body.appendChild(menu);
    setTimeout(()=>document.addEventListener('click',()=>menu.remove(),{once:true}), 10);
  };

  const showReactionPicker = (e, msgId) => {
    closeAllMenus();
    const picker = el('div','reaction-picker');
    ['❤️','😂','😮','😢','😠','👍','👎','🔥'].forEach(emoji=>{
      const s=el('span'); s.textContent=emoji;
      s.onclick=()=>{reactToMsg(msgId,emoji);picker.remove();};
      picker.appendChild(s);
    });
    picker.style.position='fixed'; picker.style.left=Math.min((e.clientX||200),window.innerWidth-200)+'px';
    picker.style.top=((e.clientY||200)-60)+'px';
    document.body.appendChild(picker);
    setTimeout(()=>document.addEventListener('click',()=>picker.remove(),{once:true}),10);
  };

  const reactToMsg = (id, emoji) => {
    if (!socket||!currentChat) return;
    socket.emit('react',{id,emoji,userId:me.id,col:currentChat.type==='group'?'messages':'private_messages',groupId:currentChat.type==='group'?currentChat.id:null,receiverId:currentChat.type==='private'?currentChat.id:null});
  };

  const deleteMessage = (msg) => {
    if (!socket||!currentChat) return;
    socket.emit('delete_msg',{id:msg.id,groupId:currentChat.type==='group'?currentChat.id:null,receiverId:currentChat.type==='private'?currentChat.id:null});
  };

  const starMessage = async (id) => {
    try { await apiFetch('/chat/star',{method:'POST',body:JSON.stringify({messageId:id})}); toast('⭐ Starred'); } catch(e){toast('❌ '+e.message);}
  };

  const scrollBottom = () => { const a=$('messages-area'); if(a) a.scrollTop=a.scrollHeight; };
  const escapeHtml = s => (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  // ── Sending ────────────────────────────────────────
  const sendMessage = () => {
    const text = $('msg-input').value.trim();
    if (!text&&!replyTo) return;
    if (!currentChat||!socket) return;
    const payload = { text, senderId:me.id, senderName:me.username, replyTo:replyTo?.id||null };
    if (currentChat.type==='global') {} 
    else if (currentChat.type==='group') payload.groupId=currentChat.id;
    else payload.receiverId=currentChat.id;
    socket.emit('send_message', payload);
    $('msg-input').value=''; $('send-btn').style.display='none'; $('voice-btn').style.display='';
    cancelReply(); stopTyping();
  };

  const onMsgInput = () => {
    const has = $('msg-input').value.trim().length>0;
    $('send-btn').style.display = has?'':'none';
    $('voice-btn').style.display = has?'none':'';
    startTyping();
  };

  const onMsgKey = (e) => {
    if (e.key==='Enter' && !e.shiftKey && enterToSend) { e.preventDefault(); sendMessage(); }
  };

  const startTyping = () => {
    if (!socket||!currentChat) return;
    if (!isTyping) { isTyping=true; socket.emit('typing',{senderId:me.id,senderName:me.username,groupId:currentChat.type==='group'?currentChat.id:null,receiverId:currentChat.type==='private'?currentChat.id:null}); }
    clearTimeout(typingTimer); typingTimer=setTimeout(stopTyping, 3000);
  };
  const stopTyping = () => {
    if (!socket||!currentChat||!isTyping) return;
    isTyping=false; socket.emit('stop_typing',{groupId:currentChat.type==='group'?currentChat.id:null,receiverId:currentChat.type==='private'?currentChat.id:null});
  };

  // ── Reply ──────────────────────────────────────────
  const setReply = (msg) => {
    replyTo=msg; $('reply-preview').style.display='flex';
    $('reply-text').textContent = msg.voiceUrl?'🎤 Voice note': msg.mediaUrl?'📎 Attachment':(msg.text||'').slice(0,60);
    $('msg-input').focus();
  };
  const cancelReply = () => { replyTo=null; $('reply-preview').style.display='none'; };

  // ── File attach ────────────────────────────────────
  let _fileAccept='', _fileUploadType='media';
  const triggerFileInput = (accept, type) => {
    $('file-input').accept=accept; _fileUploadType=type;
    $('file-input').click(); $('attach-menu').style.display='none'; attachMenuOpen=false;
  };

  const onFileSelected = async (e) => {
    const file=e.target.files[0]; if(!file) return;
    toast('⬆ Uploading…');
    try {
      const url = await uploadFile(file, _fileUploadType);
      const mtype = file.type.startsWith('video')?'video':file.type.startsWith('image')?'image':'document';
      const payload = { senderId:me.id, senderName:me.username, mediaUrl:url, mediaType:mtype, text:null, replyTo:replyTo?.id||null };
      if (currentChat.type==='group') payload.groupId=currentChat.id;
      else if (currentChat.type==='private') payload.receiverId=currentChat.id;
      socket.emit('send_message', payload); cancelReply(); toast('✅ Sent');
    } catch(e2) { toast('❌ Upload failed: '+e2.message); }
    e.target.value='';
  };

  const toggleAttachMenu = () => {
    attachMenuOpen=!attachMenuOpen; $('attach-menu').style.display=attachMenuOpen?'block':'none';
  };

  // ── Voice notes ────────────────────────────────────
  const startRecording = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      mediaRecorder=new MediaRecorder(stream); audioChunks=[];
      mediaRecorder.ondataavailable=ev=>audioChunks.push(ev.data);
      mediaRecorder.start(); recSeconds=0;
      $('recording-bar').style.display='flex'; $('voice-btn').classList.add('recording');
      recInterval=setInterval(()=>{ recSeconds++; const m=Math.floor(recSeconds/60),s=recSeconds%60; $('rec-timer').textContent=m+':'+(s<10?'0'+s:s); },1000);
    } catch { toast('❌ Microphone access denied'); }
  };

  const stopRecording = async () => {
    if (!mediaRecorder||mediaRecorder.state!=='recording') return;
    clearInterval(recInterval); $('recording-bar').style.display='none'; $('voice-btn').classList.remove('recording');
    const duration = recSeconds;
    mediaRecorder.stop();
    mediaRecorder.onstop = async () => {
      const blob=new Blob(audioChunks,{type:'audio/webm'}); const file=new File([blob],'voice_'+Date.now()+'.webm',{type:'audio/webm'});
      try {
        toast('⬆ Sending voice note…');
        const url=await uploadFile(file,'voice');
        const m=Math.floor(duration/60),s=duration%60;
        const payload={senderId:me.id,senderName:me.username,voiceUrl:url,voiceDuration:m+':'+(s<10?'0'+s:s),text:null};
        if(currentChat.type==='group') payload.groupId=currentChat.id;
        else if(currentChat.type==='private') payload.receiverId=currentChat.id;
        socket.emit('send_message',payload); toast('✅ Sent');
      } catch(e2) { toast('❌ Failed to send voice note'); }
    };
    mediaRecorder.stream.getTracks().forEach(t=>t.stop());
  };

  const cancelRecording = () => {
    if (mediaRecorder&&mediaRecorder.state==='recording') { mediaRecorder.stop(); mediaRecorder.stream.getTracks().forEach(t=>t.stop()); }
    clearInterval(recInterval); $('recording-bar').style.display='none'; $('voice-btn').classList.remove('recording');
  };

  const playVoice = (url, btn) => {
    const playing = btn.dataset.playing;
    if (playing) { btn._audio.pause(); btn.textContent='▶'; delete btn.dataset.playing; return; }
    const audio=new Audio(url); btn._audio=audio; btn.textContent='⏸'; btn.dataset.playing='1';
    audio.play(); audio.onended=()=>{btn.textContent='▶';delete btn.dataset.playing;};
  };

  // ── Emoji picker ───────────────────────────────────
  const buildEmojiGrid = () => {
    const grid=$('emoji-grid'); grid.innerHTML='';
    EMOJIS.forEach(e=>{ const s=el('span'); s.textContent=e; s.onclick=()=>{$('msg-input').value+=e; $('emoji-picker').style.display='none'; onMsgInput();}; grid.appendChild(s); });
  };
  const toggleEmojiPicker = () => { const ep=$('emoji-picker'); ep.style.display=ep.style.display==='none'?'block':'none'; };

  // ── Image view ─────────────────────────────────────
  const openImage = (url) => { const w=window.open(); w.document.write(`<img src="${url}" style="max-width:100%;max-height:100vh;display:block;margin:auto;background:#000"/>`); };

  // ── WebRTC calls ───────────────────────────────────
  const startCall = async (type) => {
    if (!currentChat||currentChat.type!=='private') return;
    callTarget=currentChat.id; callType=type;
    try {
      const constraints = type==='video'?{audio:true,video:true}:{audio:true,video:false};
      localStream=await navigator.mediaDevices.getUserMedia(constraints);
      $('local-video').srcObject=localStream;
      peerConn=new RTCPeerConnection(ICE);
      localStream.getTracks().forEach(t=>peerConn.addTrack(t,localStream));
      peerConn.ontrack=e=>{ $('remote-video').srcObject=e.streams[0]; };
      peerConn.onicecandidate=e=>{ if(e.candidate) socket.emit('ice_candidate',{to:callTarget,candidate:e.candidate}); };
      const offer=await peerConn.createOffer(); await peerConn.setLocalDescription(offer);
      socket.emit('call_user',{to:callTarget,from:me.id,fromName:me.username,callType:type,offer});
      $('call-name-active').textContent=currentChat.name;
      $('modal-active-call').style.display='flex';
      startCallTimer();
    } catch(e2) { toast('❌ Could not start call: '+e2.message); endCall(); }
  };

  const acceptCall = async () => {
    $('modal-incoming-call').style.display='none';
    try {
      const constraints=callType==='video'?{audio:true,video:true}:{audio:true,video:false};
      localStream=await navigator.mediaDevices.getUserMedia(constraints);
      $('local-video').srcObject=localStream;
      peerConn=new RTCPeerConnection(ICE);
      localStream.getTracks().forEach(t=>peerConn.addTrack(t,localStream));
      peerConn.ontrack=e=>{ $('remote-video').srcObject=e.streams[0]; };
      peerConn.onicecandidate=e=>{ if(e.candidate) socket.emit('ice_candidate',{to:callTarget,candidate:e.candidate}); };
      await peerConn.setRemoteDescription(new RTCSessionDescription(socket._pendingOffer));
      const answer=await peerConn.createAnswer(); await peerConn.setLocalDescription(answer);
      socket.emit('call_answer',{to:callTarget,answer});
      const tgt=allUsers.find(u=>u.id===callTarget)||{};
      $('call-name-active').textContent=tgt.username||'Caller';
      $('modal-active-call').style.display='flex';
      startCallTimer();
    } catch(e2) { toast('❌ Could not accept call'); endCall(); }
  };

  const rejectCall = () => { socket.emit('call_reject',{to:callTarget}); $('modal-incoming-call').style.display='none'; callTarget=null; };

  const endCall = () => {
    if (callTarget && socket) socket.emit('call_end',{to:callTarget});
    if (peerConn) { peerConn.close(); peerConn=null; }
    if (localStream) { localStream.getTracks().forEach(t=>t.stop()); localStream=null; }
    clearInterval(callTimerInterval); callSeconds=0; $('call-timer').textContent='00:00';
    $('modal-active-call').style.display='none'; $('modal-incoming-call').style.display='none';
    callTarget=null; isMuted=false; isCamOff=false;
  };

  const startCallTimer = () => {
    callSeconds=0; clearInterval(callTimerInterval);
    callTimerInterval=setInterval(()=>{ callSeconds++; const m=Math.floor(callSeconds/60),s=callSeconds%60; $('call-timer').textContent=(m<10?'0'+m:m)+':'+(s<10?'0'+s:s); },1000);
  };

  const toggleMute = () => {
    if (!localStream) return;
    isMuted=!isMuted; localStream.getAudioTracks().forEach(t=>t.enabled=!isMuted);
    $('btn-mute').textContent=isMuted?'🔇':'🎤';
  };
  const toggleCamera = () => {
    if (!localStream) return;
    isCamOff=!isCamOff; localStream.getVideoTracks().forEach(t=>t.enabled=!isCamOff);
    $('btn-cam').textContent=isCamOff?'🚫':'📷';
  };
  const toggleSpeaker = () => { toast('Speaker toggled'); };

  // ── Search ─────────────────────────────────────────
  const onSearch = async (q) => {
    const sr=$('search-results');
    if (!q.trim()) { sr.style.display='none'; return; }
    sr.style.display='block'; sr.innerHTML='';
    const results = allUsers.filter(u=>u.username.toLowerCase().includes(q.toLowerCase())&&u.id!==me.id);
    if (!results.length) { sr.innerHTML='<div style="padding:.75rem 1rem;color:var(--text-muted);font-size:.88rem">No users found</div>'; return; }
    for (const u of results.slice(0,8)) {
      const item=el('div','search-result-item');
      item.innerHTML=`<div class="chat-item-avatar">${u.avatar?`<img src="${u.avatar}"/>`:''}${!u.avatar?initials(u.username):''}</div><div class="chat-name">${u.username}</div>`;
      item.onclick=()=>{ sr.style.display='none'; $('search-input').value=''; openChat({type:'private',id:u.id,name:u.username,avatar:u.avatar}); };
      sr.appendChild(item);
    }
  };

  // ── Groups ─────────────────────────────────────────
  const openCreateGroup = () => { $('modal-create-group').style.display='flex'; };
  const createGroup = async () => {
    const name=$('grp-name').value.trim(), desc=$('grp-desc').value.trim();
    if (!name) return toast('Group name required');
    try {
      const g=await apiFetch('/groups',{method:'POST',body:JSON.stringify({name,description:desc})});
      groups=[...groups,g]; renderGroupList(); closeModal('modal-create-group');
      $('grp-name').value=''; $('grp-desc').value=''; toast('✅ Group created');
    } catch(e) { toast('❌ '+e.message); }
  };

  const joinGroup = async (id) => {
    try { await apiFetch(`/groups/${id}/join`,{method:'POST'}); await loadGroups(); renderGroupList(); toast('✅ Joined group'); }
    catch(e) { toast('❌ '+e.message); }
  };

  const openChatInfo = () => {
    if (!currentChat) return;
    if (currentChat.type==='group') {
      const g=groups.find(g=>g.id===currentChat.id);
      if (!g) return;
      const isAdmin=g.admins.includes(me.id);
      toast(`${g.name} – ${g.members.length} members${isAdmin?' (Admin)':''}`);
    }
  };

  const openChatMenu = (e) => {
    e.stopPropagation();
    const m=$('chat-menu'); m.style.display=m.style.display==='none'?'block':'none';
  };

  const blockCurrentUser = async () => {
    if (!currentChat||currentChat.type!=='private') return;
    if (!confirm('Block this user?')) return;
    try { await apiFetch(`/users/${currentChat.id}/block`,{method:'POST'}); toast('User blocked'); closeChat(); closeAllMenus(); }
    catch(e) { toast('❌ '+e.message); }
  };

  const clearChat = () => { if(confirm('Clear all messages?')) { $('msgs-inner').innerHTML=''; closeAllMenus(); } };

  // ── Stories ────────────────────────────────────────
  const openAddStory = () => { $('modal-add-story').style.display='flex'; };

  const switchStoryTab = (tab, btn) => {
    storyTab=tab;
    document.querySelectorAll('.story-tab').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    $('story-text-input').style.display=tab==='text'?'':'none';
    $('story-media-input').style.display=tab!=='text'?'':'none';
    if (tab==='photo') $('story-file-input').accept='image/*';
    else if (tab==='video') $('story-file-input').accept='video/*';
  };

  const setStoryBg = (c) => { storyBgColor=c; };

  const previewStoryMedia = (e) => {
    storyMediaFile=e.target.files[0];
    if (!storyMediaFile) return;
    const prev=$('story-preview'); prev.innerHTML='';
    const url=URL.createObjectURL(storyMediaFile);
    if (storyMediaFile.type.startsWith('image')) { const img=el('img'); img.src=url; prev.appendChild(img); }
    else { const vid=el('video'); vid.src=url; vid.controls=true; prev.appendChild(vid); }
  };

  const postStory = async () => {
    try {
      let mediaUrl=null, mediaType=storyTab, text=null;
      if (storyTab==='text') { text=$('story-text').value.trim(); if(!text) return toast('Enter some text'); }
      else {
        if (!storyMediaFile) return toast('Select a file');
        toast('⬆ Uploading…'); mediaUrl=await uploadFile(storyMediaFile,'status'); mediaType=storyTab;
      }
      const story=await apiFetch('/status/story',{method:'POST',body:JSON.stringify({mediaUrl,mediaType,text,bgColor:storyBgColor})});
      socket.emit('story_posted',{userId:me.id,username:me.username});
      await loadStories(); renderStoriesList(); closeModal('modal-add-story');
      $('story-text').value=''; storyMediaFile=null; $('story-preview').innerHTML=''; toast('✅ Status posted');
    } catch(e) { toast('❌ '+e.message); }
  };

  const viewStory = (ugIdx, sIdx) => {
    storyUserIndex=ugIdx; storyIndex=sIdx;
    const sg=storyGroups[ugIdx]; if(!sg) return;
    const story=sg.stories[sIdx]; if(!story) return;
    $('sv-avatar').textContent=initials(sg.username);
    $('sv-username').textContent=sg.username;
    $('sv-time').textContent=fmtDate(new Date(story.createdAt));
    const content=$('story-content'); content.innerHTML='';
    if (story.mediaType==='photo'||story.mediaUrl?.match(/\.(jpg|jpeg|png|gif|webp)$/i))
      content.innerHTML=`<img src="${story.mediaUrl}" alt="status"/>`;
    else if (story.mediaType==='video'||story.mediaUrl?.match(/\.(mp4|webm)$/i))
      content.innerHTML=`<video src="${story.mediaUrl}" autoplay controls></video>`;
    else { const card=el('div','story-text-card'); card.style.background=story.bgColor||'#6C3EF4'; card.textContent=story.text||''; content.appendChild(card); }
    $('modal-story-viewer').style.display='flex';
    // Progress bar
    const fill=$('story-prog-fill'); fill.style.width='0%'; fill.style.transition='';
    requestAnimationFrame(()=>{ fill.style.transition='width 5s linear'; fill.style.width='100%'; });
    clearTimeout(storyTimer); storyTimer=setTimeout(()=>nextStory(), 5000);
    // mark view
    apiFetch(`/status/stories/${story.id}/view`,{method:'POST'}).catch(()=>{});
  };

  const nextStory = () => {
    clearTimeout(storyTimer);
    const sg=storyGroups[storyUserIndex];
    if (sg && storyIndex<sg.stories.length-1) viewStory(storyUserIndex,storyIndex+1);
    else if (storyUserIndex<storyGroups.length-1) viewStory(storyUserIndex+1,0);
    else closeModal('modal-story-viewer');
  };
  const prevStory = () => {
    clearTimeout(storyTimer);
    if (storyIndex>0) viewStory(storyUserIndex,storyIndex-1);
    else if (storyUserIndex>0) { const sg=storyGroups[storyUserIndex-1]; viewStory(storyUserIndex-1,sg.stories.length-1); }
  };

  // ── Settings ───────────────────────────────────────
  const openSettings = () => {
    const user=me;
    const av=$('settings-avatar');
    if (user.avatar) av.innerHTML=`<img src="${user.avatar}" alt="${user.username}"/><div class="av-edit-hint">Edit</div>`;
    else { av.textContent=initials(user.username); const h=el('div','av-edit-hint'); h.textContent='Edit'; av.appendChild(h); }
    $('settings-name').textContent=user.username;
    $('settings-bio').textContent=user.bio||'Hey there! I am using ChatStream.';
    $('settings-phone').textContent=user.phone||user.email||'';
    const s=user.settings||{};
    $('priv-lastseen').value=s.lastSeenVisible||'everyone';
    $('priv-photo').value=s.profilePhotoVisible||'everyone';
    $('priv-status').value=s.statusVisible||'everyone';
    $('priv-read').checked=s.readReceipts!==false;
    $('notif-msgs').checked=s.notifications!==false;
    $('notif-sound').checked=s.notificationSound!==false;
    $('notif-vib').checked=s.vibration!==false;
    $('notif-grp').checked=s.groupNotifications!==false;
    $('theme-toggle').checked=(s.theme||'dark')==='dark';
    $('font-size').value=s.fontSize||'medium';
    $('enter-send').checked=s.enterToSend!==false;
    $('auto-dl').checked=s.mediaAutoDownload!==false;
    $('modal-settings').style.display='flex';
  };

  const closeSettings = () => { $('modal-settings').style.display='none'; };

  const saveSetting = async (key, value) => {
    try {
      const updated=await apiFetch('/settings',{method:'PUT',body:JSON.stringify({[key]:value})});
      me.settings={...me.settings,...updated};
      if (key==='enterToSend') enterToSend=value;
    } catch(e) { toast('❌ '+e.message); }
  };

  const saveSelectSetting = (key, value) => saveSetting(key, value);

  const toggleTheme = (isDark) => {
    document.body.classList.toggle('dark', isDark); document.body.classList.toggle('light', !isDark);
    saveSetting('theme', isDark?'dark':'light');
  };

  const setFontSize = (size) => {
    document.body.classList.remove('font-small','font-medium','font-large');
    document.body.classList.add('font-'+size); saveSetting('fontSize', size);
  };

  const setWallpaper = (w) => {
    document.body.classList.remove('wallpaper-dots','wallpaper-waves');
    if (w!=='default'&&w!=='none') document.body.classList.add('wallpaper-'+w);
    saveSetting('wallpaper', w);
  };

  const changeAvatar = () => {
    const inp=document.createElement('input'); inp.type='file'; inp.accept='image/*';
    inp.onchange=async(e)=>{
      const file=e.target.files[0]; if(!file) return;
      toast('⬆ Uploading avatar…');
      try { const url=await uploadFile(file,'avatars'); me.avatar=url; updateMyAvatar(); toast('✅ Avatar updated'); openSettings(); }
      catch(e2) { toast('❌ '+e2.message); }
    }; inp.click();
  };

  const openEditProfile = () => {
    $('ep-user').value=me.username; $('ep-bio').value=me.bio||''; $('ep-email').value=me.email||''; $('ep-phone').value=me.phone||'';
    $('modal-edit-profile').style.display='flex';
  };

  const saveProfile = async () => {
    const username=$('ep-user').value.trim(), bio=$('ep-bio').value.trim(), email=$('ep-email').value.trim(), phone=$('ep-phone').value.trim();
    try {
      const updated=await apiFetch('/auth/profile',{method:'PUT',body:JSON.stringify({username,bio,email,phone})});
      me={...me,...updated}; updateMyAvatar(); closeModal('modal-edit-profile'); openSettings(); toast('✅ Profile updated');
    } catch(e) { toast('❌ '+e.message); }
  };

  const openChangePassword = () => { $('cp-cur').value=''; $('cp-new').value=''; $('cp-con').value=''; $('modal-change-pw').style.display='flex'; };
  const changePassword = async () => {
    const cur=$('cp-cur').value, nw=$('cp-new').value, con=$('cp-con').value;
    if (nw!==con) return toast('Passwords do not match');
    if (nw.length<6) return toast('Password must be at least 6 characters');
    try { await apiFetch('/auth/change-password',{method:'PUT',body:JSON.stringify({currentPassword:cur,newPassword:nw})}); closeModal('modal-change-pw'); toast('✅ Password updated'); }
    catch(e) { toast('❌ '+e.message); }
  };

  const openTwoStep = () => { $('ts-pin').value=''; $('ts-pin2').value=''; $('modal-two-step').style.display='flex'; };
  const saveTwoStep = async () => {
    const pin=$('ts-pin').value, pin2=$('ts-pin2').value;
    if (pin!==pin2) return toast('PINs do not match');
    if (pin.length!==6||!/^\d+$/.test(pin)) return toast('PIN must be 6 digits');
    try { await apiFetch('/settings/two-step-pin',{method:'POST',body:JSON.stringify({pin})}); closeModal('modal-two-step'); toast('✅ Two-step verification enabled'); }
    catch(e) { toast('❌ '+e.message); }
  };
  const disableTwoStep = async () => {
    try { await apiFetch('/settings/two-step-pin',{method:'POST',body:JSON.stringify({pin:null})}); closeModal('modal-two-step'); toast('✅ Two-step verification disabled'); }
    catch(e) { toast('❌ '+e.message); }
  };

  const openBlockedList = async () => {
    try {
      const blocked=await apiFetch('/users/blocked');
      const list=$('blocked-list'); list.innerHTML='';
      if (!blocked.length) { list.innerHTML='<div style="padding:1rem;color:var(--text-muted);text-align:center">No blocked users</div>'; }
      else blocked.forEach(u=>{ const item=el('div','search-result-item'); item.innerHTML=`<div class="chat-item-avatar">${initials(u.username)}</div><div style="flex:1"><div class="chat-name">${u.username}</div></div><button class="unblock-btn" onclick="App.unblockUser('${u.id}')">Unblock</button>`; list.appendChild(item); });
      $('modal-blocked').style.display='flex';
    } catch(e) { toast('❌ '+e.message); }
  };

  const unblockUser = async (id) => {
    try { await apiFetch(`/users/${id}/block`,{method:'DELETE'}); openBlockedList(); toast('✅ Unblocked'); }
    catch(e) { toast('❌ '+e.message); }
  };

  const openStarredMessages = async () => {
    try {
      const msgs=await apiFetch('/chat/starred');
      const list=$('starred-list'); list.innerHTML='';
      if (!msgs.length) { list.innerHTML='<div style="padding:1rem;color:var(--text-muted);text-align:center">No starred messages</div>'; }
      else msgs.forEach(m=>{ const item=el('div','chat-item'); item.innerHTML=`<div class="chat-item-info"><div class="chat-name">${escapeHtml(m.text||'📎 Media')}</div><div class="chat-preview">${fmtDate(new Date(m.createdAt))}</div></div>`; list.appendChild(item); });
      $('modal-starred').style.display='flex';
    } catch(e) { toast('❌ '+e.message); }
  };

  const openNewChat = () => { $('nc-search').value=''; $('nc-results').innerHTML=''; $('modal-new-chat').style.display='flex'; };
  const searchForNewChat = async (q) => {
    if (!q.trim()) { $('nc-results').innerHTML=''; return; }
    const results=allUsers.filter(u=>u.username.toLowerCase().includes(q.toLowerCase())&&u.id!==me.id);
    const container=$('nc-results'); container.innerHTML='';
    results.slice(0,10).forEach(u=>{ const item=el('div','search-result-item'); item.innerHTML=`<div class="chat-item-avatar">${u.avatar?`<img src="${u.avatar}"/>`:''}${!u.avatar?initials(u.username):''}</div><div><div class="chat-name">${u.username}</div></div>`; item.onclick=()=>{ closeModal('modal-new-chat'); openChat({type:'private',id:u.id,name:u.username,avatar:u.avatar}); }; container.appendChild(item); });
    if (!results.length) container.innerHTML='<div style="padding:1rem;color:var(--text-muted)">No users found</div>';
  };

  const closeModal = (id) => { $(id).style.display='none'; };

  // ── Overlay click close ────────────────────────────
  document.addEventListener('click', e => {
    if (e.target.classList.contains('modal-overlay') && !e.target.classList.contains('story-viewer-ov')) {
      e.target.style.display='none';
    }
    if (!e.target.closest('.attach-wrap')) { $('attach-menu').style.display='none'; attachMenuOpen=false; }
    if (!e.target.closest('.chat-hdr-actions') && !e.target.closest('.chat-menu')) $('chat-menu').style.display='none';
    if (!e.target.closest('.emoji-btn') && !e.target.closest('.emoji-picker')) $('emoji-picker').style.display='none';
  });

  // ── Auto-login ─────────────────────────────────────
  const init = async () => {
    const saved=localStorage.getItem('cs_token');
    if (saved) {
      token=saved;
      try { me=await apiFetch('/auth/me'); initApp(); }
      catch { localStorage.removeItem('cs_token'); token=null; }
    }
  };

  init();

  // ── Public API ─────────────────────────────────────
  return {
    showAuthTab, togglePwd, login, register, logout, deleteAccount,
    openChat, closeChat, sendMessage, onMsgInput, onMsgKey,
    toggleAttachMenu, triggerFileInput, onFileSelected,
    startRecording, stopRecording, cancelRecording, playVoice,
    toggleEmojiPicker, openImage, setReply, cancelReply,
    startCall, acceptCall, rejectCall, endCall, toggleMute, toggleCamera, toggleSpeaker,
    onSearch, switchTab,
    openCreateGroup, createGroup, joinGroup, openChatInfo, openChatMenu, blockCurrentUser, clearChat,
    openAddStory, switchStoryTab, setStoryBg, previewStoryMedia, postStory, viewStory, nextStory, prevStory,
    openSettings, closeSettings, saveSetting, saveSelectSetting, toggleTheme, setFontSize, setWallpaper,
    changeAvatar, openEditProfile, saveProfile,
    openChangePassword, changePassword,
    openTwoStep, saveTwoStep, disableTwoStep,
    openBlockedList, unblockUser,
    openStarredMessages, openNewChat, searchForNewChat,
    closeModal, reactToMsg, scrollToMsg: (id)=>document.querySelector(`.msg-bubble[data-id="${id}"]`)?.scrollIntoView({behavior:'smooth'}),
    viewContact: openChatInfo,
  };
})();
