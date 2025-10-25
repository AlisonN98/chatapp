// Chat application with localStorage for persistence and offline support
let currentUser = '';
const messagesKey = 'chatMessages';
const pendingMessagesKey = 'pendingMessages';
let isOnline = navigator.onLine;
let retryCount = 0;
const maxRetries = 3;

// DOM elements
const userSelect = document.getElementById('userSelect');
const messageInput = document.getElementById('messageInput');
const sendButton = document.getElementById('sendButton');
const photoButton = document.getElementById('photoButton');
const photoInput = document.getElementById('photoInput');
const chatMessages = document.getElementById('chatMessages');

// Connection status indicator
const connectionStatus = document.createElement('div');
connectionStatus.id = 'connectionStatus';
connectionStatus.style.cssText = `
    position: fixed;
    top: 10px;
    right: 10px;
    padding: 8px 12px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 600;
    z-index: 1000;
    transition: all 0.3s ease;
`;
document.body.appendChild(connectionStatus);

// Load messages from localStorage
function loadMessages() {
    const saved = localStorage.getItem(messagesKey);
    return saved ? JSON.parse(saved) : [];
}

// Save messages to localStorage
function saveMessages(messages) {
    localStorage.setItem(messagesKey, JSON.stringify(messages));
}

// Load pending messages
function loadPendingMessages() {
    const saved = localStorage.getItem(pendingMessagesKey);
    return saved ? JSON.parse(saved) : [];
}

// Save pending messages
function savePendingMessages(messages) {
    localStorage.setItem(pendingMessagesKey, JSON.stringify(messages));
}

// Update connection status
function updateConnectionStatus() {
    if (isOnline) {
        connectionStatus.textContent = '🟢 Online';
        connectionStatus.style.background = '#4CAF50';
        connectionStatus.style.color = 'white';
    } else {
        connectionStatus.textContent = '🔴 Offline';
        connectionStatus.style.background = '#f44336';
        connectionStatus.style.color = 'white';
    }
}

// Check if we can sync (simulate network check)
function canSync() {
    // In a real app, this would check actual network connectivity
    // For now, we'll use a simple timeout to simulate network issues
    return new Promise((resolve) => {
        setTimeout(() => {
            resolve(isOnline && Math.random() > 0.3); // 70% success rate when online
        }, 100);
    });
}

// Sync pending messages
async function syncPendingMessages() {
    if (!isOnline) return;
    
    const pending = loadPendingMessages();
    if (pending.length === 0) return;
    
    try {
        const canSyncNow = await canSync();
        if (canSyncNow) {
            const messages = loadMessages();
            messages.push(...pending);
            saveMessages(messages);
            savePendingMessages([]);
            console.log('Messages synced successfully');
        }
    } catch (error) {
        console.log('Sync failed, will retry later');
    }
}

// Display all messages
function displayMessages() {
    const messages = loadMessages();
    chatMessages.innerHTML = '';
    
    if (messages.length === 0) {
        chatMessages.innerHTML = '';
        return;
    }
    
    messages.forEach(msg => {
        if (msg.isPhoto) {
            addMessageToUI(msg.user, msg.text, msg.timestamp, false, msg.id, true, msg.photoData, msg.selfDestruct);
        } else {
            addMessageToUI(msg.user, msg.text, msg.timestamp, false, msg.id);
        }
    });
    
    scrollToBottom();
}

// Add message to UI
function addMessageToUI(user, text, timestamp, animate = true, messageId = null, isPhoto = false, photoData = null, selfDestruct = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${user === currentUser ? 'sent' : 'received'}`;
    if (messageId) messageDiv.dataset.messageId = messageId;
    
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    
    if (isPhoto && photoData) {
        // Photo message
        const photoContainer = document.createElement('div');
        photoContainer.className = 'photo-message';
        
        const img = document.createElement('img');
        img.src = photoData;
        img.alt = 'Photo message';
        
        if (selfDestruct) {
            const timer = document.createElement('div');
            timer.className = 'photo-timer';
            timer.textContent = 'Self-destructing...';
            photoContainer.appendChild(timer);
            
            // Start self-destruct timer (30 seconds)
            let timeLeft = 30;
            const timerInterval = setInterval(() => {
                timeLeft--;
                timer.textContent = `${timeLeft}s`;
                if (timeLeft <= 0) {
                    clearInterval(timerInterval);
                    // Replace image with overlay
                    img.style.display = 'none';
                    const overlay = document.createElement('div');
                    overlay.className = 'photo-overlay';
                    overlay.textContent = 'Photo deleted';
                    photoContainer.appendChild(overlay);
                }
            }, 1000);
        }
        
        photoContainer.appendChild(img);
        bubble.appendChild(photoContainer);
    } else {
        // Text message
        const textDiv = document.createElement('div');
        textDiv.textContent = text;
        bubble.appendChild(textDiv);
    }
    
    const infoDiv = document.createElement('div');
    infoDiv.className = 'message-info';
    const time = new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    infoDiv.textContent = time;
    
    // Add delete button for own messages
    if (user === currentUser && messageId) {
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'message-actions';
        
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-btn';
        deleteBtn.textContent = '🗑️ Delete';
        deleteBtn.onclick = () => deleteMessage(messageId);
        
        actionsDiv.appendChild(deleteBtn);
        bubble.appendChild(actionsDiv);
    }
    
    bubble.appendChild(infoDiv);
    messageDiv.appendChild(bubble);
    chatMessages.appendChild(messageDiv);
}

// Delete message function
function deleteMessage(messageId) {
    if (confirm('Are you sure you want to delete this message?')) {
        const messages = loadMessages();
        const filteredMessages = messages.filter(msg => msg.id !== messageId);
        saveMessages(filteredMessages);
        displayMessages();
    }
}

// Scroll to bottom of chat
function scrollToBottom() {
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Send message with offline support
async function sendMessage() {
    const text = messageInput.value.trim();
    
    if (!text || !currentUser) return;
    
    const message = {
        user: currentUser,
        text: text,
        timestamp: new Date().toISOString(),
        id: Date.now() + Math.random(), // Unique ID for tracking
        isPhoto: false
    };
    
    // Show message immediately in UI (optimistic update)
    addMessageToUI(currentUser, text, message.timestamp, true, message.id);
    messageInput.value = '';
    
    // Try to sync immediately
    try {
        const canSyncNow = await canSync();
        if (canSyncNow) {
            // Online - save directly
            const messages = loadMessages();
            messages.push(message);
            saveMessages(messages);
            console.log('Message sent successfully');
        } else {
            // Offline or poor connection - queue for later
            const pending = loadPendingMessages();
            pending.push(message);
            savePendingMessages(pending);
            console.log('Message queued for later sync');
            
            // Show a small indicator that message is pending
            showPendingIndicator();
        }
    } catch (error) {
        // Network error - queue for later
        const pending = loadPendingMessages();
        pending.push(message);
        savePendingMessages(pending);
        console.log('Message queued due to network error');
        showPendingIndicator();
    }
    
    displayMessages();
}

// Send photo message
async function sendPhotoMessage(file, selfDestruct = false) {
    if (!file || !currentUser) return;
    
    const reader = new FileReader();
    reader.onload = async function(e) {
        const photoData = e.target.result;
        const message = {
            user: currentUser,
            text: selfDestruct ? '📸 Self-destructing photo' : '📸 Photo',
            timestamp: new Date().toISOString(),
            id: Date.now() + Math.random(),
            isPhoto: true,
            photoData: photoData,
            selfDestruct: selfDestruct
        };
        
        // Show message immediately in UI
        addMessageToUI(currentUser, message.text, message.timestamp, true, message.id, true, photoData, selfDestruct);
        
        // Try to sync immediately
        try {
            const canSyncNow = await canSync();
            if (canSyncNow) {
                const messages = loadMessages();
                messages.push(message);
                saveMessages(messages);
                console.log('Photo sent successfully');
            } else {
                const pending = loadPendingMessages();
                pending.push(message);
                savePendingMessages(pending);
                console.log('Photo queued for later sync');
                showPendingIndicator();
            }
        } catch (error) {
            const pending = loadPendingMessages();
            pending.push(message);
            savePendingMessages(pending);
            console.log('Photo queued due to network error');
            showPendingIndicator();
        }
        
        displayMessages();
    };
    reader.readAsDataURL(file);
}

// Show pending messages indicator
function showPendingIndicator() {
    const indicator = document.createElement('div');
    indicator.id = 'pendingIndicator';
    indicator.textContent = '📤 Messages queued for sync';
    indicator.style.cssText = `
        position: fixed;
        bottom: 80px;
        left: 50%;
        transform: translateX(-50%);
        background: #ff9800;
        color: white;
        padding: 8px 16px;
        border-radius: 20px;
        font-size: 12px;
        z-index: 1000;
        animation: pulse 2s infinite;
    `;
    
    // Remove existing indicator
    const existing = document.getElementById('pendingIndicator');
    if (existing) existing.remove();
    
    document.body.appendChild(indicator);
    
    // Auto-remove after 3 seconds
    setTimeout(() => {
        if (indicator.parentNode) {
            indicator.parentNode.removeChild(indicator);
        }
    }, 3000);
}

// User selection change
userSelect.addEventListener('change', (e) => {
    currentUser = e.target.value;
    
    if (currentUser) {
        messageInput.disabled = false;
        sendButton.disabled = false;
        photoButton.disabled = false;
        photoInput.disabled = false;
        messageInput.focus();
    } else {
        messageInput.disabled = true;
        sendButton.disabled = true;
        photoButton.disabled = true;
        photoInput.disabled = true;
    }
    
    displayMessages();
});

// Send button click
sendButton.addEventListener('click', sendMessage);

// Enter key to send
messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendMessage();
    }
});

// Photo button click
photoButton.addEventListener('click', () => {
    photoInput.click();
});

// Photo input change
photoInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        // Ask if they want self-destructing photo
        const selfDestruct = confirm('Do you want this photo to self-destruct after 30 seconds?');
        sendPhotoMessage(file, selfDestruct);
        photoInput.value = ''; // Reset input
    }
});

// Poll for new messages and sync every 2 seconds
setInterval(async () => {
    if (currentUser) {
        const currentScrollPos = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight;
        const wasAtBottom = currentScrollPos < 100;
        
        // Try to sync pending messages
        await syncPendingMessages();
        
        displayMessages();
        
        if (wasAtBottom) {
            scrollToBottom();
        }
    }
}, 2000);

// Network status listeners
window.addEventListener('online', () => {
    isOnline = true;
    updateConnectionStatus();
    syncPendingMessages();
});

window.addEventListener('offline', () => {
    isOnline = false;
    updateConnectionStatus();
});

// Initial setup
updateConnectionStatus();
displayMessages();

// Add CSS for pulse animation
const style = document.createElement('style');
style.textContent = `
    @keyframes pulse {
        0% { opacity: 1; }
        50% { opacity: 0.5; }
        100% { opacity: 1; }
    }
`;
document.head.appendChild(style);

