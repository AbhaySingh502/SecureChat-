import { useEffect, useRef, useState } from 'react';
import { connectWS } from './ws';
import { Video, Paperclip, Download, X, Pencil, Mic, Trash2, StopCircle, Search, Check, CheckCheck, Reply, Edit2, Smile, MapPin, MonitorUp, ShieldCheck } from 'lucide-react';
import { encryptData, decryptData } from './utils/crypto';
import VideoCall from './VideoCall';
import Whiteboard from './Whiteboard';
import ScreenShare from './ScreenShare';
import './app.css';

export default function App() {
    const timer = useRef(null);
    const socket = useRef(null);
    const [userName, setUserName] = useState('');
    const [showNamePopup, setShowNamePopup] = useState(true);
    const [inputName, setInputName] = useState('');
    const [typers, setTypers] = useState([]);
    const [recorders, setRecorders] = useState([]);
    const userNameRef = useRef(''); // Added to keep track of name for reconnects

    const [messages, setMessages] = useState([]);
    const [text, setText] = useState('');

    // Video Call States
    const [callStatus, setCallStatus] = useState('idle'); // idle, receiving_call, calling, connecting, in_call
    const [incomingCallData, setIncomingCallData] = useState(null);
    const [callPartnerData, setCallPartnerData] = useState(null);

    // Whiteboard State
    const [showWhiteboard, setShowWhiteboard] = useState(false);

    // Voice Note States
    const [isRecording, setIsRecording] = useState(false);
    const [recordingTime, setRecordingTime] = useState(0);
    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);
    const recordTimerRef = useRef(null);

    // File Transfer States
    const fileInputRef = useRef(null);
    const [selectedFile, setSelectedFile] = useState(null);
    const [filePreview, setFilePreview] = useState(null);

    // Advanced Chat States
    const [searchActive, setSearchActive] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [replyingTo, setReplyingTo] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [hoveredMessageId, setHoveredMessageId] = useState(null);
    const [activeSharer, setActiveSharer] = useState(null);

    useEffect(() => {
        const s = connectWS();
        socket.current = s;

        // Auto-rejoin on reconnect
        s.on('connect', () => {
            if (userNameRef.current) {
                s.emit('joinRoom', userNameRef.current);
            }
        });

        s.on('roomNotice', (data) => {
            setMessages((prev) => [
                ...prev,
                {
                    id: Date.now(),
                    type: "system",
                    text: data.text,
                    ts: Date.now(),
                }
            ]);
        });

        s.on('chatMessage', (msg) => {
            // Decrypt message content
            let decryptedText = msg.text;
            if (msg.text) {
                decryptedText = decryptData(msg.text);
            }

            let decryptedFileData = null;
            if (msg.type === 'file' && msg.fileData) {
                decryptedFileData = decryptData(msg.fileData);
            }

            let decryptedLoc = null;
            if (msg.type === 'location' && msg.locationData) {
                decryptedLoc = decryptData(msg.locationData);
            }

            const receivedMsg = {
                ...msg,
                text: decryptedText,
                fileData: decryptedFileData,
                locationData: decryptedLoc
            };

            setMessages((prev) => [...prev, receivedMsg]);

            if (receivedMsg.sender !== userNameRef.current && receivedMsg.id) {
                s.emit('messageDelivered', { msgId: receivedMsg.id, reader: userNameRef.current });
                if (document.hasFocus()) {
                    s.emit('messageSeen', { msgId: receivedMsg.id, reader: userNameRef.current });
                }
            }
        });

        const handleFocus = () => {
            setMessages(prev => {
                prev.forEach(m => {
                    if (m.sender !== userNameRef.current && m.status !== 'seen') {
                        s.emit('messageSeen', { msgId: m.id, reader: userNameRef.current });
                    }
                });
                return prev;
            });
        };
        window.addEventListener('focus', handleFocus);

        s.on('addReaction', (data) => setMessages(m => m.map(msg => msg.id === data.msgId ? { ...msg, reactions: { ...msg.reactions, [data.emoji]: [...(msg.reactions?.[data.emoji] || []), data.userName] } } : msg)));
        s.on('editMessage', (data) => setMessages(m => m.map(msg => msg.id === data.msgId ? { ...msg, text: decryptData(data.encryptedText), isEdited: true } : msg)));
        s.on('deleteMessage', (data) => setMessages(m => m.map(msg => msg.id === data.msgId ? { ...msg, isDeleted: true } : msg)));
        s.on('messageDelivered', (data) => setMessages(m => m.map(msg => msg.id === data.msgId && msg.status !== 'seen' ? { ...msg, status: 'delivered' } : msg)));
        s.on('messageSeen', (data) => setMessages(m => m.map(msg => msg.id === data.msgId ? { ...msg, status: 'seen' } : msg)));
        s.on('startScreenShare', (sharer) => setActiveSharer(sharer));

        s.on('typing', (typerName) => {
            setTypers((prev) => {
                const isExist = prev.find((typer) => typer === typerName);
                if (!isExist) {
                    return [...prev, typerName];
                }
                return prev;
            });
        });

        s.on('stopTyping', (typerName) => {
            setTypers((prev) => prev.filter((typer) => typer !== typerName));
        });

        s.on('recording', (recName) => {
            setRecorders((prev) => {
                const isExist = prev.find((r) => r === recName);
                if (!isExist) return [...prev, recName];
                return prev;
            });
        });

        s.on('stopRecording', (recName) => {
            setRecorders((prev) => prev.filter((r) => r !== recName));
        });

        return () => {
            window.removeEventListener('focus', handleFocus);
            s.disconnect();
        };
    }, []);

    useEffect(() => {
        if (!socket.current) return;
        const s = socket.current;

        const handleIncomingCall = (data) => {
            // We only receive calls if we are idle and it's not our own call
            if (data.caller !== userName && callStatus === 'idle') {
                setIncomingCallData(data);
                setCallStatus('receiving_call');
            }
        };

        s.on('incomingCall', handleIncomingCall);

        return () => {
            s.off('incomingCall', handleIncomingCall);
        };
    }, [userName, callStatus]);

    useEffect(() => {
        if (text) {
            socket.current.emit('typing', userName);
            clearTimeout(timer.current);
        }

        timer.current = setTimeout(() => {
            socket.current.emit('stopTyping', userName);
        }, 1000);

        return () => {
            clearTimeout(timer.current);
        };
    }, [text, userName]);

    // FORMAT TIMESTAMP TO HH:MM FOR MESSAGES
    function formatTime(ts) {
        const d = new Date(ts);
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    }

    // SUBMIT NAME TO GET STARTED, OPEN CHAT WINDOW WITH INITIAL MESSAGE
    function handleNameSubmit(e) {
        e.preventDefault();
        const trimmed = inputName.trim();
        if (!trimmed) return;

        // join room
        socket.current.emit('joinRoom', trimmed);

        setUserName(trimmed);
        userNameRef.current = trimmed;
        setShowNamePopup(false);
    }

    // FILE SELECTION HANDLE
    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Optional check for size e.g., 5MB base64 might be huge but works for demo
        if (file.size > 10 * 1024 * 1024) {
            alert('File is too large! Please keep it under 10MB.');
            return;
        }

        setSelectedFile(file);

        // Create preview for image
        if (file.type.startsWith('image/')) {
            const tempUrl = URL.createObjectURL(file);
            setFilePreview(tempUrl);
        } else {
            setFilePreview(null);
        }
    };

    const clearFile = () => {
        setSelectedFile(null);
        setFilePreview(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    }

    // AUDIO RECORDING FUNCTIONS
    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorderRef.current = new MediaRecorder(stream);
            audioChunksRef.current = [];

            mediaRecorderRef.current.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorderRef.current.onstop = () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                const audioFile = new File([audioBlob], `Voice Note.webm`, { type: 'audio/webm' });
                setSelectedFile(audioFile);
                setFilePreview(null);

                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorderRef.current.start();
            setIsRecording(true);
            setRecordingTime(0);
            socket.current.emit('recording', userName);

            recordTimerRef.current = setInterval(() => {
                setRecordingTime((prev) => prev + 1);
            }, 1000);
        } catch (err) {
            console.error("Could not start recording:", err);
            alert("Microphone access is required for voice notes.");
        }
    };

    const stopRecording = (cancel = false) => {
        if (mediaRecorderRef.current && isRecording) {
            if (cancel) {
                // Override onstop so it just kills the stream without saving
                mediaRecorderRef.current.onstop = () => {
                    mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
                };
            }
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            clearInterval(recordTimerRef.current);
            socket.current.emit('stopRecording', userName);
        }
    };

    // FORMAT SECONDS TO MM:SS
    const formatDuration = (seconds) => {
        const m = String(Math.floor(seconds / 60)).padStart(2, '0');
        const s = String(seconds % 60).padStart(2, '0');
        return `${m}:${s}`;
    };

    // ADVANCED HANDLERS
    const handleReaction = (msgId, emoji) => {
        setMessages(m => m.map(msg => msg.id === msgId ? { ...msg, reactions: { ...msg.reactions, [emoji]: [...(msg.reactions?.[emoji] || []), userName] } } : msg));
        socket.current.emit('addReaction', { msgId, emoji, userName });
        setHoveredMessageId(null);
    };

    const handleDelete = (msgId) => {
        setMessages(m => m.map(msg => msg.id === msgId ? { ...msg, isDeleted: true } : msg));
        socket.current.emit('deleteMessage', { msgId });
    };

    const triggerEdit = (msg) => {
        setEditingId(msg.id);
        setText(msg.text || '');
        setReplyingTo(null);
        clearFile();
    };

    const exportChat = () => {
        const chatText = messages.map(m => {
            if (m.type === 'system') return `[System] ${m.text}`;
            return `[${formatTime(m.ts)}] ${m.sender}: ${m.isDeleted ? '🚫 This message was deleted' : m.text || (m.type === 'file' ? '[File attached]' : '')}`;
        }).join('\n');

        const blob = new Blob([chatText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `WhatsApp_Chat_Export_${new Date().toISOString().split('T')[0]}.txt`;
        a.click();
    };

    const handleLocationShare = () => {
        if (!navigator.geolocation) return alert("Geolocation is not supported by your browser!");
        navigator.geolocation.getCurrentPosition((pos) => {
            const { latitude, longitude } = pos.coords;
            const t = "Shared Location";
            const encryptedText = encryptData(t);
            const locObj = JSON.stringify({ lat: latitude, lng: longitude });
            const encryptedLoc = encryptData(locObj);

            const msg = {
                id: Date.now(),
                sender: userName,
                text: t,
                type: 'location',
                locationData: locObj,
                ts: Date.now(),
                status: 'sent',
            };
            setMessages(m => [...m, msg]);

            socket.current.emit('chatMessage', {
                ...msg,
                text: encryptedText,
                locationData: encryptedLoc
            });
        }, (err) => {
            alert(`Unable to fetch location. Please ensure you have granted location permissions.`);
        });
    };

    // SEND MESSAGE FUNCTION
    function sendMessage() {
        if (!text.trim() && !selectedFile) return;

        const baseMsg = {
            id: editingId || Date.now(),
            sender: userName,
            ts: Date.now(),
            status: 'sent',
            replyTo: replyingTo ? replyingTo.id : null,
            replyToText: replyingTo ? (replyingTo.isDeleted ? '🚫 Deleted Message' : (replyingTo.text || '[File/Audio Element]')) : null,
            replyToSender: replyingTo ? replyingTo.sender : null
        };

        if (editingId) {
            const encryptedText = encryptData(text.trim());
            setMessages(m => m.map(msg => msg.id === editingId ? { ...msg, text: text.trim(), isEdited: true } : msg));
            socket.current.emit('editMessage', { msgId: editingId, encryptedText });
            setText('');
            setEditingId(null);
            return;
        }

        if (selectedFile) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const base64Data = e.target.result;
                const encryptedData = encryptData(base64Data);
                const encryptedText = text.trim() ? encryptData(text.trim()) : '';

                const msg = {
                    ...baseMsg,
                    text: text.trim(),
                    type: 'file',
                    fileName: selectedFile.name,
                    fileType: selectedFile.type,
                    fileSize: selectedFile.size,
                    fileData: base64Data
                };

                setMessages((m) => [...m, msg]);

                // emit encrypted
                socket.current.emit('chatMessage', {
                    ...msg,
                    text: encryptedText,
                    fileData: encryptedData
                });

                setText('');
                clearFile();
                setReplyingTo(null);
            };
            reader.readAsDataURL(selectedFile);
        } else {
            const t = text.trim();
            const encryptedText = encryptData(t);

            const msg = {
                ...baseMsg,
                text: t,
            };
            setMessages((m) => [...m, msg]);

            socket.current.emit('chatMessage', {
                ...msg,
                text: encryptedText
            });

            setText('');
            setReplyingTo(null);
        }
    }

    // HANDLE ENTER KEY TO SEND MESSAGE
    function handleKeyDown(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    }

    // START VIDEO CALL
    const handleStartCall = () => {
        setCallStatus('calling');
        socket.current.emit('callRoom', { caller: userName });
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-zinc-100 p-4 font-inter relative overflow-hidden">

            {showWhiteboard && <Whiteboard socket={socket} onClose={() => setShowWhiteboard(false)} />}

            <VideoCall
                socket={socket}
                userName={userName}
                callStatus={callStatus}
                setCallStatus={setCallStatus}
                incomingCallData={incomingCallData}
                callPartnerData={callPartnerData}
                setCallPartnerData={setCallPartnerData}
            />

            <ScreenShare
                socket={socket}
                userName={userName}
                activeSharer={activeSharer}
                setActiveSharer={setActiveSharer}
            />

            {/* ENTER YOUR NAME TO START CHATTING */}
            {showNamePopup && (
                <div className="fixed inset-0 flex items-center justify-center z-40">
                    <div className="bg-white rounded-xl shadow-lg max-w-md p-6">
                        <h1 className="text-xl font-semibold text-black">Enter your name</h1>
                        <p className="text-sm text-gray-500 mt-1">
                            Enter your name to start chatting. This will be used to identify
                        </p>
                        <form onSubmit={handleNameSubmit} className="mt-4">
                            <input
                                autoFocus
                                value={inputName}
                                onChange={(e) => setInputName(e.target.value)}
                                className="w-full border border-gray-200 rounded-md px-3 py-2 outline-green-500 placeholder-gray-400"
                                placeholder="Your name (e.g. John Doe)"
                            />
                            <button
                                type="submit"
                                className="block ml-auto mt-3 px-4 py-1.5 rounded-full bg-green-500 text-white font-medium cursor-pointer hover:bg-green-600 transition-colors">
                                Continue
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* CHAT WINDOW */}
            {!showNamePopup && (
                <div className="w-full max-w-2xl h-[90vh] bg-white rounded-xl shadow-md flex flex-col overflow-hidden relative z-10 transition-transform">
                    {/* CHAT HEADER */}
                    <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 bg-[#f0f2f5]">
                        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#128C7E] to-[#075E54] flex items-center justify-center text-white shadow-sm border-2 border-white shrink-0">
                            <ShieldCheck className="w-[22px] h-[22px]" />
                        </div>
                        <div className="flex-1 leading-tight">
                            <div className="text-[16px] font-bold text-[#111b21] tracking-tight">
                                SecureChat
                            </div>
                        </div>
                        <div className="flex gap-1.5 sm:gap-4 items-center justify-end">
                            {searchActive ? (
                                <div className="flex items-center gap-1.5 sm:gap-2 bg-white rounded-full px-2 sm:px-3 py-1 shadow-sm border border-gray-200 shrink-0 border-transparent">
                                    <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-400" />
                                    <input
                                        autoFocus
                                        type="text"
                                        placeholder="Search..."
                                        className="outline-none text-xs sm:text-sm w-16 sm:w-32 bg-transparent"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                    />
                                    <button onClick={() => { setSearchActive(false); setSearchQuery(''); }} className="text-gray-400 hover:text-gray-600"><X className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></button>
                                </div>
                            ) : (
                                <button onClick={() => setSearchActive(true)} title="Search Chat" className="p-1.5 sm:p-2 text-gray-500 rounded-full hover:bg-gray-200 transition-colors shrink-0">
                                    <Search className="w-4 h-4 sm:w-5 sm:h-5" />
                                </button>
                            )}
                            <button onClick={exportChat} title="Export Chat" className="p-1.5 sm:p-2 text-gray-500 rounded-full hover:bg-gray-200 transition-colors shrink-0">
                                <Download className="w-4 h-4 sm:w-5 sm:h-5" />
                            </button>
                            <div className="text-sm text-gray-500 hidden sm:block border-l pl-4 border-gray-300">
                                Signed in as{' '}
                                <span className="font-medium text-[#303030] capitalize">
                                    {userName}
                                </span>
                            </div>
                            <button onClick={() => setShowWhiteboard(true)} title="Open whiteboard" className="p-1.5 sm:p-2 bg-blue-100 text-blue-700 rounded-full hover:bg-blue-200 transition-colors shadow-sm shrink-0">
                                <Pencil className="w-4 h-4 sm:w-5 sm:h-5" />
                            </button>
                            <button onClick={() => setActiveSharer(userName)} title="Share Screen" className="p-1.5 sm:p-2 bg-indigo-100 text-indigo-700 rounded-full hover:bg-indigo-200 transition-colors shadow-sm shrink-0">
                                <MonitorUp className="w-4 h-4 sm:w-5 sm:h-5" />
                            </button>
                            <button onClick={handleStartCall} title="Start video call" className="p-1.5 sm:p-2 bg-green-100 text-green-700 rounded-full hover:bg-green-200 transition-colors shadow-sm shrink-0">
                                <Video className="w-4 h-4 sm:w-5 sm:h-5" />
                            </button>
                        </div>
                    </div>

                    {/* CHAT MESSAGE LIST */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#efeae2] flex flex-col pt-6 bg-cover bg-center" style={{ backgroundImage: 'url("https://user-images.githubusercontent.com/15075759/28719144-86dc0f70-73b1-11e7-911d-60d70fcded21.png")' }}>

                        <div className="flex justify-center mb-4">
                            <span className="bg-[#fff3c4] text-[#716e61] text-xs px-3 py-1.5 rounded-lg shadow-sm text-center max-w-[85%]">
                                🔒 Messages and files are end-to-end encrypted. No one outside of this chat, not even the server, can read or listen to them.
                            </span>
                        </div>

                        {messages.filter(m => !searchQuery || (m.text && m.text.toLowerCase().includes(searchQuery.toLowerCase()))).map((m) => {
                            // SYSTEM MESSAGE
                            if (m.type === "system") {
                                return (
                                    <div key={m.id} className="text-center my-2">
                                        <span className="bg-white/80 backdrop-blur-sm shadow-sm text-gray-600 text-xs px-3 py-1.5 rounded-full">
                                            {m.text}
                                        </span>
                                    </div>
                                );
                            }

                            const mine = m.sender === userName;

                            return (
                                <div
                                    key={m.id}
                                    onMouseEnter={() => setHoveredMessageId(m.id)}
                                    onMouseLeave={() => setHoveredMessageId(null)}
                                    onClick={() => setHoveredMessageId(hoveredMessageId === m.id ? null : m.id)}
                                    className={`flex w-full group relative ${mine ? 'justify-end' : 'justify-start'}`}>

                                    {/* CONTEXTUAL TOOLBAR */}
                                    {hoveredMessageId === m.id && !m.isDeleted && (
                                        <div onClick={(e) => e.stopPropagation()} className={`absolute -top-7 ${mine ? 'right-0' : 'left-0'} flex items-center gap-1 bg-white border border-gray-200 shadow-md rounded-full px-2 py-1 z-30 animate-in slide-in-from-bottom-2 fade-in`}>
                                            <button onClick={() => handleReaction(m.id, '👍')} className="hover:scale-125 transition-transform">👍</button>
                                            <button onClick={() => handleReaction(m.id, '❤️')} className="hover:scale-125 transition-transform">❤️</button>
                                            <button onClick={() => handleReaction(m.id, '😂')} className="hover:scale-125 transition-transform">😂</button>
                                            <button onClick={() => handleReaction(m.id, '😮')} className="hover:scale-125 transition-transform">😮</button>
                                            <div className="w-px h-4 bg-gray-300 mx-1"></div>
                                            <button onClick={() => setReplyingTo(m)} title="Reply" className="p-1 text-gray-500 hover:text-blue-500"><Reply className="w-4 h-4" /></button>
                                            {mine && <button onClick={() => triggerEdit(m)} title="Edit" className="p-1 text-gray-500 hover:text-green-500"><Edit2 className="w-4 h-4" /></button>}
                                            {mine && <button onClick={() => handleDelete(m.id)} title="Delete" className="p-1 text-gray-500 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>}
                                        </div>
                                    )}

                                    <div
                                        className={`max-w-[85%] sm:max-w-[70%] p-[3px] rounded-2xl shadow-sm relative ${mine
                                            ? 'bg-[#d9fdd3] rounded-tr-sm'
                                            : 'bg-white rounded-tl-sm'
                                            }`}>

                                        <div className="px-2 pt-2">
                                            {!mine && <div className="text-xs font-bold text-[#128C7E] mb-1">{m.sender}</div>}

                                            {/* THREADED REPLY PREVIEW */}
                                            {m.replyTo && (
                                                <div className="bg-black/5 border-l-4 border-green-500 p-2 rounded-lg mb-2 flex flex-col cursor-pointer hover:bg-black/10 transition-colors">
                                                    <span className="text-[11px] font-bold text-green-600">{m.replyToSender}</span>
                                                    <span className="text-xs text-gray-600 truncate">{m.replyToText}</span>
                                                </div>
                                            )}

                                            {m.isDeleted ? (
                                                <div className="text-[14px] italic text-gray-500 pb-1 flex items-center gap-2 py-1">
                                                    🚫 This message was deleted
                                                </div>
                                            ) : (
                                                <>
                                                    {m.type === 'file' && m.fileData && (
                                                        <div className="mb-1">
                                                            {(m.fileType || '').startsWith('audio/') ? (
                                                                <div className="py-2 px-1">
                                                                    <audio controls src={m.fileData} className="w-[200px] sm:w-[250px] h-10 outline-none" />
                                                                </div>
                                                            ) : (m.fileType || '').startsWith('image/') ? (
                                                                <a href={m.fileData} download={m.fileName} className="block relative group">
                                                                    <img src={m.fileData} alt={m.fileName} className="w-full rounded-xl max-h-60 object-cover shadow-sm bg-black/5" />
                                                                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center">
                                                                        <Download className="w-8 h-8 text-white drop-shadow-md" />
                                                                    </div>
                                                                </a>
                                                            ) : (
                                                                <div className="flex items-center gap-3 bg-black/5 p-3 rounded-xl border border-black/5">
                                                                    <div className="p-3 bg-green-500 rounded-full text-white">
                                                                        <Paperclip className="w-5 h-5" />
                                                                    </div>
                                                                    <div className="flex-1 overflow-hidden min-w-[120px]">
                                                                        <div className="font-medium text-sm text-gray-800 truncate">{m.fileName}</div>
                                                                        <div className="text-xs text-gray-500">{(m.fileSize / 1024).toFixed(1)} KB</div>
                                                                    </div>
                                                                    <a href={m.fileData} download={m.fileName} className="ml-2">
                                                                        <div className="p-2 bg-transparent text-gray-600 hover:text-green-600 hover:bg-black/5 rounded-full transition-colors">
                                                                            <Download className="w-5 h-5" />
                                                                        </div>
                                                                    </a>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}

                                                    {m.type === 'location' && m.locationData && (
                                                        <div className="mb-1 py-1">
                                                            {(() => {
                                                                try {
                                                                    const { lat, lng } = JSON.parse(m.locationData);
                                                                    return (
                                                                        <div className="rounded-xl overflow-hidden shadow-sm relative group cursor-pointer bg-white border border-gray-100 max-w-sm">
                                                                            <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" className="block">
                                                                                <div className="h-32 bg-gray-200 w-full relative">
                                                                                    <iframe
                                                                                        width="100%"
                                                                                        height="100%"
                                                                                        frameBorder="0"
                                                                                        scrolling="no"
                                                                                        marginHeight="0"
                                                                                        marginWidth="0"
                                                                                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.005},${lat - 0.005},${lng + 0.005},${lat + 0.005}&layer=mapnik&marker=${lat},${lng}`}
                                                                                        className="pointer-events-none"
                                                                                    ></iframe>
                                                                                </div>
                                                                                <div className="p-2 flex items-center gap-3">
                                                                                    <div className="p-2 bg-[#00a884] text-white rounded-full shrink-0"><MapPin className="w-4 h-4" /></div>
                                                                                    <div className="flex-1 truncate">
                                                                                        <div className="text-[13px] font-semibold text-gray-800">Live Location</div>
                                                                                        <div className="text-[11px] text-blue-600 font-medium">Tap to view on Google Maps</div>
                                                                                    </div>
                                                                                </div>
                                                                            </a>
                                                                        </div>
                                                                    );
                                                                } catch (e) { return null; }
                                                            })()}
                                                        </div>
                                                    )}

                                                    {m.text && m.type !== 'location' && <div className="text-[15px] leading-5 text-[#111b21] pb-1 break-words">{m.text}</div>}
                                                </>
                                            )}
                                        </div>

                                        <div className="flex justify-end items-center gap-1 px-2 pb-1 text-[11px] text-gray-500 font-medium">
                                            {m.isEdited && !m.isDeleted && <span className="italic mr-1 font-normal opacity-70">(edited)</span>}
                                            <span className="opacity-80">{formatTime(m.ts)}</span>
                                            {mine && !m.isDeleted && (
                                                m.status === 'seen' ? (
                                                    <CheckCheck className="w-4 h-4 text-blue-500 ml-0.5" />
                                                ) : m.status === 'delivered' ? (
                                                    <CheckCheck className="w-4 h-4 text-gray-500 ml-0.5" />
                                                ) : (
                                                    <Check className="w-4 h-4 text-gray-400 ml-0.5" />
                                                )
                                            )}
                                        </div>

                                        {/* REACTIONS BADGE */}
                                        {m.reactions && Object.keys(m.reactions).length > 0 && !m.isDeleted && (
                                            <div className="absolute -bottom-3 right-2 bg-white border border-gray-200 shadow-sm rounded-full px-1.5 py-0.5 text-[11px] flex gap-1 items-center z-10 transition-transform hover:scale-105">
                                                {Object.entries(m.reactions).map(([emoji, users]) => (
                                                    <span key={emoji} title={users.join(', ')} className="cursor-help flex gap-0.5 items-center">{emoji} {users.length > 1 ? <span className="opacity-60 text-[9px] font-bold">{users.length}</span> : ''}</span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    {/* TYPING & RECORDING INDICATORS */}
                    {(typers.length > 0 || recorders.length > 0) && (
                        <div className="flex justify-start absolute bottom-[72px] left-4 flex-col gap-2 z-20">
                            {typers.length > 0 && (
                                <div className="bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-full shadow-sm flex items-center gap-2 border border-gray-100 animate-in fade-in slide-in-from-bottom-2">
                                    <span className="text-xs font-medium text-[#128C7E]">
                                        {typers[0]} is typing
                                    </span>
                                    <div className="typing-dots mt-1">
                                        <span></span><span></span><span></span>
                                    </div>
                                </div>
                            )}
                            {recorders.length > 0 && (
                                <div className="bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-full shadow-sm flex items-center gap-2 border border-gray-100 animate-in fade-in slide-in-from-bottom-2">
                                    <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></div>
                                    <span className="text-xs font-medium text-red-500">
                                        {recorders[0]} is recording audio
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* REPLY / EDIT PREVIEW BEFORE CHAT TEXTAREA */}
                    {(replyingTo || editingId) && (
                        <div className="px-4 py-2 border-t border-gray-200 bg-gray-50 flex items-center gap-4 relative animate-in slide-in-from-bottom-2">
                            <div className="h-full w-1 bg-green-500 absolute left-4 top-0 bottom-0"></div>
                            <div className="flex-1 ml-4 overflow-hidden">
                                <div className="text-sm font-semibold text-green-600 truncate">{editingId ? 'Editing Message' : `Replying to ${replyingTo?.sender}`}</div>
                                <div className="text-xs text-gray-500 truncate">{editingId ? 'Modify your text below' : (replyingTo?.isDeleted ? '🚫 Deleted Message' : (replyingTo?.text || '[File/Audio/Image]'))}</div>
                            </div>
                            <button onClick={() => { setReplyingTo(null); setEditingId(null); setText(''); }} className="p-2 text-gray-500 hover:bg-gray-200 rounded-full transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    )}

                    {/* File Preview before sending */}
                    {selectedFile && (
                        <div className="px-4 py-3 border-t border-gray-200 bg-gray-50 flex items-center gap-4 relative animate-in slide-in-from-bottom-5">
                            {filePreview ? (
                                <div className="h-14 w-14 rounded-lg overflow-hidden border border-black/10 shadow-sm shrink-0">
                                    <img src={filePreview} className="h-full w-full object-cover" alt="preview" />
                                </div>
                            ) : (
                                <div className="h-14 w-14 bg-blue-100 text-blue-500 rounded-lg flex items-center justify-center shrink-0 shadow-sm">
                                    <Paperclip className="w-6 h-6" />
                                </div>
                            )}
                            <div className="flex-1 overflow-hidden">
                                <div className="text-sm font-semibold truncate text-gray-800">{selectedFile.name}</div>
                                <div className="text-xs text-gray-500">{(selectedFile.size / 1024).toFixed(1)} KB • Ready to send</div>
                            </div>
                            <button onClick={clearFile} className="p-2 bg-white rounded-full shadow-sm border border-gray-200 hover:bg-gray-100 text-gray-500 transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    )}

                    {/* CHAT TEXTAREA */}
                    <div className="px-4 py-3 bg-[#f0f2f5]">
                        <div className="flex items-center gap-2">
                            {!isRecording ? (
                                <>
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        className="hidden"
                                    />
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="p-3 text-gray-500 hover:text-gray-700 transition-colors"
                                        title="Attach file"
                                    >
                                        <Paperclip className="w-[22px] h-[22px]" />
                                    </button>
                                    <button
                                        onClick={handleLocationShare}
                                        className="p-3 pl-1 text-gray-500 hover:text-red-500 transition-colors"
                                        title="Share Location"
                                    >
                                        <MapPin className="w-[22px] h-[22px]" />
                                    </button>
                                    <div className="flex-1 bg-white rounded-2xl flex items-center shadow-sm">
                                        <textarea
                                            rows={1}
                                            value={text}
                                            onChange={(e) => setText(e.target.value)}
                                            onKeyDown={handleKeyDown}
                                            placeholder="Type a message"
                                            className="w-full resize-none py-3 px-4 text-[15px] outline-none bg-transparent max-h-32"
                                        />
                                    </div>
                                    {text.trim() || selectedFile ? (
                                        <button
                                            onClick={sendMessage}
                                            className="bg-[#00a884] text-white p-3 rounded-full hover:bg-[#008f6f] transition-colors shadow-sm ml-1 shrink-0 flex items-center justify-center">
                                            <svg viewBox="0 0 24 24" height="24" width="24" preserveAspectRatio="xMidYMid meet" fill="currentColor">
                                                <path d="M1.101,21.757L23.8,12.028L1.101,2.3l0.011,7.912l13.623,1.816L1.112,13.845 L1.101,21.757z"></path>
                                            </svg>
                                        </button>
                                    ) : (
                                        <button
                                            onClick={startRecording}
                                            title="Record a voice note"
                                            className="p-3 text-gray-500 hover:text-[#00a884] transition-colors ml-1 shrink-0">
                                            <Mic className="w-[24px] h-[24px]" />
                                        </button>
                                    )}
                                </>
                            ) : (
                                <div className="flex-1 bg-white rounded-full flex items-center shadow-sm px-4 py-2 animate-in slide-in-from-right">
                                    <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse mr-3"></div>
                                    <span className="text-red-500 font-medium flex-1 tracking-wider">{formatDuration(recordingTime)}</span>
                                    <button onClick={() => stopRecording(true)} title="Cancel recording" className="p-2 text-gray-400 hover:text-red-500 transition-colors">
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                    <button onClick={() => stopRecording(false)} title="Stop & attach" className="p-2 text-green-500 hover:text-green-600 transition-colors ml-2">
                                        <StopCircle className="w-6 h-6" />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
