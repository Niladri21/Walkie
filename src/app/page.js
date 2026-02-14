"use client";
import React, { useState, useEffect, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function WalkieTalkieWeb() {
  // --- 1. CORE STATES (RECTIFIED STARTUP) ---
  const [authState, setAuthState] = useState("signin"); 
  const [signUpStep, setSignUpStep] = useState(1); 
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  
  // FIX: Start by checking if a pod name already exists in the browser
  const [hasPod, setHasPod] = useState(() => {
    if (typeof window !== 'undefined') {
      return !!localStorage.getItem('last_active_pod');
    }
    return false;
  });

  const [showSettings, setShowSettings] = useState(false);
  const [showMembers, setShowMembers] = useState(true);
  const [inVoice, setInVoice] = useState(false);

  // --- 2. USER & CONTENT STATE ---
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState(""); 
  const [profilePhoto, setProfilePhoto] = useState(""); 
  
  // FIX: Initialize with saved pod name immediately
  const [podName, setPodName] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('last_active_pod') || "";
    }
    return "";
  });

  const [podHistory, setPodHistory] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('last_active_pod');
      return saved ? [saved] : [];
    }
    return [];
  });

  const [activeChannel, setActiveChannel] = useState("walkie");
  const [accentColor] = useState("#00E676"); 
  const [messageInput, setMessageInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const scrollRef = useRef(null);

  // --- 3. DATABASE: REAL-TIME ENGINE ---
  useEffect(() => {
    if (isLoggedIn && podName) {
      fetchMessages();
      const channel = supabase.channel(`universal-realtime-${podName}`)
        .on('postgres_changes', 
          { event: 'INSERT', schema: 'public', table: 'messages' }, 
          (payload) => {
            if (payload.new.pod_name === podName && payload.new.channel === activeChannel) {
              setMessages((prev) => [...prev, payload.new]);
            }
          }
        ).subscribe();
      return () => supabase.removeChannel(channel);
    }
  }, [isLoggedIn, activeChannel, podName]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const fetchMessages = async () => {
    const { data } = await supabase.from('messages').select('*').eq('pod_name', podName).eq('channel', activeChannel).order('created_at', { ascending: true });
    if (data) setMessages(data);
  };

  const sendMessage = async () => {
    if (!messageInput.trim()) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return alert("Session lost.");
    const newMessage = { text: messageInput, user_id: user.id, username, pod_name: podName, channel: activeChannel };
    const { error } = await supabase.from('messages').insert([newMessage]);
    if (error) alert("Signal Lost: " + error.message);
    else setMessageInput(""); 
  };

  const handleStartPod = () => {
    if (!podName) return;
    localStorage.setItem('last_active_pod', podName); // Save to browser
    if (!podHistory.includes(podName)) setPodHistory([...podHistory, podName]);
    setHasPod(true);
  };

  const handleFileUpload = async (event) => {
    try {
      setIsUploading(true);
      const file = event.target.files[0];
      if (!file) return;
      const user = (await supabase.auth.getUser()).data.user;
      const fileName = `${user.id}-${Date.now()}`;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(fileName, file);
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(fileName);
      await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });
      setProfilePhoto(publicUrl);
    } catch (error) { alert(error.message); } finally { setIsUploading(false); }
  };

  const handleSignIn = async () => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
    else {
      setIsLoggedIn(true);
      const meta = data.user.user_metadata;
      setUsername(meta.display_name || "AGENT");
      setProfilePhoto(meta.avatar_url || "");
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem('last_active_pod'); // Clear saved data
    setIsLoggedIn(false);
    setHasPod(false);
    setPodName("");
    setPodHistory([]);
  };

  // --- UI: AUTH ---
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#121212] flex flex-col items-center justify-center p-6 text-white uppercase font-black">
        <h1 style={{ color: accentColor }} className="text-7xl mb-12 tracking-tighter italic">WALKIE</h1>
        {authState === "signin" ? (
          <div className="w-full max-w-sm space-y-4">
            <input type="email" placeholder="Email" className="w-full p-4 rounded-2xl bg-[#1E1E1E] border border-gray-800 text-white outline-none" onChange={(e) => setEmail(e.target.value)} />
            <input type="password" placeholder="Password" className="w-full p-4 rounded-2xl bg-[#1E1E1E] border border-gray-800 text-white outline-none" onChange={(e) => setPassword(e.target.value)} />
            <button onClick={handleSignIn} style={{ backgroundColor: accentColor }} className="w-full p-4 rounded-2xl text-black">Connect</button>
            <button onClick={() => setAuthState("signup")} className="w-full text-gray-500 text-[10px] mt-4 uppercase tracking-widest">Sign Up</button>
          </div>
        ) : (
          <div className="w-full max-w-sm space-y-6">
            <div className="flex justify-center space-x-2 mb-4">
              {[1, 2, 4].map(s => <div key={s} className={`h-1 w-8 rounded-full ${signUpStep >= s ? 'bg-[#00E676]' : 'bg-gray-800'}`} />)}
            </div>
            {signUpStep === 1 && <input type="email" placeholder="Email" className="w-full p-4 rounded-2xl bg-[#1E1E1E] text-white" onChange={(e) => setEmail(e.target.value)} />}
            {signUpStep === 2 && <input type="password" placeholder="Password" className="w-full p-4 rounded-2xl bg-[#1E1E1E] text-white" onChange={(e) => setPassword(e.target.value)} />}
            {signUpStep === 4 && <input type="text" placeholder="Callsign" className="w-full p-4 rounded-2xl bg-[#1E1E1E] text-white" onChange={(e) => setUsername(e.target.value)} />}
            <button onClick={() => signUpStep < 4 ? setSignUpStep(signUpStep === 2 ? 4 : signUpStep + 1) : alert("Complete")} style={{ backgroundColor: accentColor }} className="w-full p-4 rounded-2xl text-black">Next</button>
          </div>
        )}
      </div>
    );
  }

  // --- UI: POD INIT ---
  if (!hasPod) {
    return (
      <div className="min-h-screen bg-[#121212] flex flex-col items-center justify-center p-6 text-white uppercase font-black">
        <h2 className="text-3xl mb-10 italic">Initialize Pod</h2>
        <input type="text" value={podName} placeholder="Pod Name" className="w-full max-sm p-4 rounded-2xl bg-[#1E1E1E] border border-gray-800 mb-4 outline-none uppercase" onChange={(e) => setPodName(e.target.value.toUpperCase())} />
        <button onClick={handleStartPod} className="w-full max-sm p-4 rounded-2xl bg-white text-black">Start Ops</button>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#121212] text-white overflow-hidden font-sans uppercase font-black relative">
      <div className="w-72 bg-[#1E1E1E] flex flex-col border-r border-gray-800/30">
        <div className="p-8">
          <h1 style={{ color: accentColor }} className="text-4xl tracking-tighter italic leading-none">WALKIE</h1>
          <p className="text-[10px] text-gray-600 mt-2 tracking-widest">{podName}</p>
        </div>
        <div className="flex-1 px-4 space-y-6">
          <div className="flex items-center justify-between mb-2 px-2">
            <p className="text-[10px] text-gray-600 tracking-widest">Comms</p>
            <button onClick={() => { setHasPod(false); localStorage.removeItem('last_active_pod'); }} className="w-5 h-5 flex items-center justify-center rounded-md bg-gray-800 text-gray-400 text-xs">+</button>
          </div>
          {['walkie'].map(ch => (
            <div key={ch} onClick={() => setActiveChannel(ch)} className={`p-3 rounded-xl cursor-pointer flex items-center ${activeChannel === ch ? 'bg-white/5 border border-gray-800 text-white' : 'text-gray-400'}`}>
              <span className="mr-3 font-mono text-xl" style={{ color: activeChannel === ch ? accentColor : 'inherit' }}>#</span><span className="text-xs">{ch}</span>
            </div>
          ))}
          <div onClick={() => setInVoice(!inVoice)} className={`p-3 rounded-xl cursor-pointer ${inVoice ? 'bg-white/5 border border-[#00E676]/20' : 'text-gray-400'}`}>
              <div className="flex items-center"><span className="mr-3">🔊</span><span className="text-xs">Hangout</span></div>
          </div>
        </div>
        <div className="p-4 bg-[#181818]">
          <div className="bg-[#121212] p-4 rounded-[1.8rem] border border-gray-800 flex items-center justify-between shadow-xl">
             <div className="flex items-center space-x-3 overflow-hidden">
               <div className="w-10 h-10 rounded-full bg-blue-600 flex-shrink-0 overflow-hidden flex items-center justify-center">
                 {profilePhoto ? <img src={profilePhoto} className="w-full h-full object-cover" /> : username.charAt(0)}
               </div>
               <span className="text-xs truncate max-w-[80px]">{username}</span>
             </div>
             <button onClick={() => setShowSettings(true)} className="text-gray-500">⚙️</button>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col bg-[#121212]">
        <div className="h-20 border-b border-gray-800/30 flex items-center px-10">
           <span className="text-xl mr-6 italic"># {activeChannel}</span>
           <div className="flex items-center space-x-3 overflow-x-auto py-2 scrollbar-hide">
             {podHistory.map((pod, i) => (
               <button key={i} onClick={() => { setPodName(pod); localStorage.setItem('last_active_pod', pod); }} className={`px-4 py-1.5 rounded-full text-[10px] tracking-widest border ${podName === pod ? 'bg-[#00E676] text-black border-[#00E676]' : 'bg-transparent text-gray-500 border-gray-800'}`}>{pod}</button>
             ))}
           </div>
           <button onClick={() => setShowMembers(!showMembers)} className="ml-auto text-xl">👤</button>
        </div>

        <div className="flex-1 p-10 flex flex-col space-y-4 overflow-y-auto" ref={scrollRef}>
           {messages.map((msg, i) => (
             <div key={i} className="bg-[#1E1E1E] p-4 rounded-2xl border border-gray-800 max-w-md self-start">
               <span className="text-[10px]" style={{ color: accentColor }}>{msg.username}</span>
               <p className="text-sm normal-case font-medium">{msg.text}</p>
             </div>
           ))}
        </div>

        <div className="p-10">
          <div className="bg-[#1E1E1E] rounded-[2rem] p-3 flex items-center px-6 border border-gray-800 shadow-xl">
            <input type="text" value={messageInput} onChange={(e) => setMessageInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendMessage()} placeholder={`Transmit to ${podName}...`} className="flex-1 bg-transparent p-3 outline-none text-sm normal-case" />
            <button onClick={sendMessage} style={{ backgroundColor: accentColor }} className="px-8 py-3 rounded-2xl text-black text-xs font-black shadow-lg">Send</button>
          </div>
        </div>
      </div>

      <div className={`transition-all border-l border-gray-800/30 bg-[#1E1E1E] ${showMembers ? 'w-64' : 'w-0 overflow-hidden'}`}>
        <div className="p-6">
          <p className="text-[10px] text-gray-600 mb-6 tracking-widest px-2 font-black">Squad List</p>
          <div className="p-3 bg-black/20 rounded-2xl border border-[#00E676]/20 flex items-center space-x-3">
             <div className="w-8 h-8 rounded-full bg-blue-600 relative">
               {profilePhoto ? <img src={profilePhoto} className="w-full h-full rounded-full object-cover" /> : username.charAt(0)}
               <div className="absolute bottom-0 right-0 w-2 h-2 bg-[#00E676] rounded-full border border-[#1E1E1E]"></div>
             </div>
             <div className="flex flex-col"><span className="text-[10px] text-white leading-none">{username}</span><span className="text-[8px] text-[#00E676] mt-1 uppercase">Active</span></div>
          </div>
        </div>
      </div>

      {showSettings && (
        <div className="absolute inset-0 bg-black/90 z-50 flex items-center justify-center p-6 text-center">
          <div className="bg-[#1E1E1E] p-10 rounded-[3rem] border border-gray-800 w-full max-w-md">
            <h2 className="text-3xl mb-8 tracking-tighter italic uppercase">Settings</h2>
            <div className="space-y-6">
               <div className="bg-black/20 p-4 rounded-2xl border border-gray-800">
                  <p className="text-gray-600 text-[10px] mb-4 uppercase">Update Profile Signal</p>
                  <label className="flex items-center justify-center w-full p-4 border-2 border-dashed border-gray-800 rounded-xl cursor-pointer hover:border-[#00E676] transition-colors">
                    <span className="text-[10px]">{isUploading ? "UPLOADING..." : "SELECT FROM GALLERY"}</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" disabled={isUploading} />
                  </label>
               </div>
               <button onClick={() => setShowSettings(false)} className="w-full p-4 rounded-2xl bg-white text-black font-black mt-2">Close Settings</button>
               <button onClick={handleLogout} className="w-full p-4 rounded-2xl bg-red-600/20 text-red-500 border border-red-500/30 font-black">Emergency Logout</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}