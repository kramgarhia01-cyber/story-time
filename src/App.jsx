import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { ReaderAnalytics } from "./ReaderAnalytics";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, ChevronRight, LockKeyhole, LogOut, Plus, Save, Send, Settings2, UserRound, X } from "lucide-react";

const SITE_NAME = "THE STORY ROOM";
const AUTHOR_NAME = "An Independent Author";
const NOVEL_TITLE = "The Weight of a Touch";
const NOVEL_COVER_QUOTE = "Some touches last a moment. Their weight lasts a lifetime.";
const NOVEL_TAGLINE = "The storm passed. Something remained.";
const NOVEL_DESCRIPTION = "Some lives change in an instant. Others change so quietly that nobody notices. Daniel's life seemed ordinary. But some things, once they enter your life, never truly leave.";
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

// Embedded browsers may deny reads or allow reads but reject writes.
const temporaryValues = new Map();
const readerStorage = {
  getItem(key) {
    if (temporaryValues.has(key)) return temporaryValues.get(key);
    try { return window.localStorage.getItem(key); }
    catch { return null; }
  },
  setItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
      temporaryValues.delete(key);
    } catch {
      temporaryValues.set(key, String(value));
    }
  }
};

function visitorId() {
  const key = "story-room-visitor-v1";
  const saved = readerStorage.getItem(key);
  if (saved) return saved;
  const crypto = window.crypto;
  if (!crypto?.getRandomValues) return null;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const id = Array.from(bytes, (byte, i) =>
    ([4, 6, 8, 10].includes(i) ? "-" : "") + byte.toString(16).padStart(2, "0")
  ).join("");
  readerStorage.setItem(key, id);
  return id;
}

const demoChapters = [
  { id: "demo-1", chapter_number: 1, title: "The Quiet House", content: "The first chapter will appear here once you publish it from the author dashboard.\\n\\nThis is preview content only. Connect Supabase to publish your real chapters.", status: "published", published_at: new Date().toISOString() }
];

function App() {
  const [route, setRoute] = useState(window.location.hash || "#/");
  const [chapters, setChapters] = useState([]);
  const [session, setSession] = useState(null);
  const [authReady,setAuthReady]=useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const [fontSize, setFontSize] = useState(18);
  const [readingTheme, setReadingTheme] = useState(() => readerStorage.getItem("story-room-reading-theme-v1") || "dark");
  const [bookmarkedIds, setBookmarkedIds] = useState(() => {
    try { return JSON.parse(readerStorage.getItem("story-room-bookmarks-v1") || "[]"); }
    catch { return []; }
  });
  const progressKey = "story-room-progress-v1";
  const [progressByChapter, setProgressByChapter] = useState(() => {
    try { return JSON.parse(readerStorage.getItem("story-room-reading-progress-v1") || "{}"); }
    catch { return {}; }
  });
  const [lastRead, setLastRead] = useState(() => readerStorage.getItem(progressKey) || "");
  const [draft, setDraft] = useState({ id: null, chapter_number: "", title: "", content: "", status: "draft" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [readerComments, setReaderComments] = useState([]);
  const [adminComments, setAdminComments] = useState([]);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentName, setCommentName] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [likesCount, setLikesCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [visitorKey] = useState(visitorId);

  const chapterId = route.startsWith("#/read/") ? route.slice(7) : null;
  const currentChapter = useMemo(() => chapters.find(c => String(c.id) === chapterId), [chapters, chapterId]);

  useEffect(() => {
    const onHash = () => setRoute(window.location.hash || "#/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!supabase) { setChapters(demoChapters); setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => {setSession(data.session);setAuthReady(true);});
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    loadChapters();
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !authReady || session || !visitorKey || route.startsWith("#/admin") || route.startsWith("#/login")) return;
    const send = (chapter,progress) => {supabase.rpc("record_reader_activity",{p_visitor:visitorKey,p_chapter:chapter,p_progress:progress}).then(()=>{},()=>{});};
    send(null,0);
    if (!currentChapter || currentChapter.status !== "published") return;
    send(currentChapter.id,0);
    let active=0, max=0;
    const tick=()=>{
      if(document.visibilityState!=="visible" || !document.hasFocus()) return;
      const prose=document.querySelector(".prose");
      if(!prose)return;
      active+=5;
      const bounds=prose.getBoundingClientRect();
      max=Math.max(max,Math.min(100,Math.max(0,Math.round((window.innerHeight-bounds.top)/Math.max(1,bounds.height)*100))));
      const words=(currentChapter.content||"").trim().split(/\s+/).length;
      const minimum=Math.max(15,words/350*60);
      const qualified=Math.min(max,Math.floor(active/minimum*100));
      send(currentChapter.id,qualified);
    };
    const timer=window.setInterval(tick,5000);
    return ()=>window.clearInterval(timer);
  },[authReady,session,visitorKey,route,currentChapter?.id]);

  async function loadChapters() {
    if (!supabase) return;
    setLoading(true);
    setLoadFailed(false);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const { data, error } = await supabase.from("chapters").select("*")
        .eq("status", "published").order("chapter_number").abortSignal(controller.signal);
      if (error) throw error;
      setChapters(data || []);
    } catch {
      setLoadFailed(true);
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  }

  async function loadAdminChapters() {
    if (!supabase) return;
    const { data, error } = await supabase.from("chapters").select("*").order("chapter_number");
    if (error) setNotice(error.message);
    else setChapters(data || []);
    await loadAdminComments();
  }

  async function loadReaderInteractions(id) {
    const [{ data: comments, error: commentsError }, { data: likes, error: likesError }] = await Promise.all([
      supabase.from("comments").select("*").eq("chapter_id", id).eq("status", "approved").order("created_at"),
      supabase.from("chapter_likes").select("visitor_key").eq("chapter_id", id)
    ]);
    if (commentsError) setNotice(commentsError.message);
    else setReaderComments(comments || []);
    if (likesError) setNotice(likesError.message);
    else {
      setLikesCount(likes?.length || 0);
      setLiked((likes || []).some(x => x.visitor_key === visitorKey));
    }
  }

  async function loadAdminComments() {
    if (!supabase) return;
    const { data, error } = await supabase.from("comments").select("*").order("created_at", { ascending: false });
    if (error) setNotice(error.message);
    else setAdminComments(data || []);
  }

  async function submitComment(e) {
    e.preventDefault();
    if (!supabase || !currentChapter || submittingComment) return;
    const name = commentName.trim();
    const body = commentBody.trim();
    if (!name || !body) return;
    setSubmittingComment(true);
    const id = currentChapter.id;
    const { error } = await supabase.from("comments").insert({ chapter_id: id, author_name: name, body, status: "approved", is_author_reply: false, parent_id: null });
    setSubmittingComment(false);
    if (error) setNotice(error.message);
    else {
      setCommentBody("");
      setNotice("Thanks! Your comment is now public.");
      await loadReaderInteractions(id);
    }
  }

  async function toggleLike() {
    if (!supabase || !currentChapter) return;
    if (!visitorKey) return setNotice("Likes are unavailable in this browser.");
    if (liked) { setNotice("You've already liked this chapter on this browser."); return; }
    const { error } = await supabase.from("chapter_likes").insert({ chapter_id: currentChapter.id, visitor_key: visitorKey });
    if (error) {
      if (error.code === "23505") setLiked(true);
      else setNotice(error.message);
    } else { setLiked(true); setLikesCount(n => n + 1); }
  }

  async function removeComment(id) {
    if (!confirm("Delete this comment and any replies permanently?")) return;
    const { error } = await supabase.from("comments").delete().eq("id", id);
    setNotice(error ? error.message : "Comment deleted.");
    await loadAdminComments();
  }

  async function sendAuthorReply(parent) {
    const body = (replyDrafts[parent.id] || "").trim();
    if (!body) return;
    const { error } = await supabase.from("comments").insert({ chapter_id: parent.chapter_id, author_name: "Author", body, status: "approved", is_author_reply: true, parent_id: parent.id });
    if (error) setNotice(error.message);
    else { setReplyDrafts(old => ({ ...old, [parent.id]: "" })); setNotice("Author reply posted."); await loadAdminComments(); }
  }


  useEffect(() => {
    if (currentChapter?.id && supabase) loadReaderInteractions(currentChapter.id);
  }, [currentChapter?.id]);

  useEffect(() => {
    if (!currentChapter?.id) return;
    const savedPercent = Number(progressByChapter[currentChapter.id] || 0);
    if (savedPercent <= 0) return;
    const frame = window.requestAnimationFrame(() => {
      const prose = document.querySelector(".prose");
      if (!prose) return;
      const top = window.scrollY + prose.getBoundingClientRect().top;
      const scrollable = Math.max(0, prose.offsetHeight - window.innerHeight * 0.65);
      const target = top + (savedPercent / 100) * scrollable - window.innerHeight * 0.35;
      window.scrollTo(0, Math.max(0, target));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [currentChapter?.id]);

  useEffect(() => {
    if (!currentChapter?.id) return;
    const updateProgress = () => {
      const prose = document.querySelector(".prose");
      if (!prose) return;
      const bounds = prose.getBoundingClientRect();
      const top = window.scrollY + bounds.top;
      const height = Math.max(1, prose.offsetHeight - window.innerHeight * 0.65);
      const percent = ((window.scrollY - top + window.innerHeight * 0.35) / height) * 100;
      saveReadingProgress(currentChapter.id, percent);
    };
    window.addEventListener("scroll", updateProgress, { passive: true });
    return () => window.removeEventListener("scroll", updateProgress);
  }, [currentChapter?.id]);
  const sorted = [...chapters].filter(c => c.status === "published").sort((a,b) => a.chapter_number - b.chapter_number);

  const isNovel = route === "#/novel" || route === "#/novel#chapters";
  function showChapterList() {
    document.getElementById("chapters")?.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    if (route === "#/novel#chapters") showChapterList();
  }, [route]);

  function go(path) {
    if (path === "/novel#chapters" && route === "#" + path) return showChapterList();
    window.location.hash = path;
    window.scrollTo(0, 0);
  }
  function markRead(id) { readerStorage.setItem(progressKey, id); setLastRead(id); }
  function saveReadingProgress(id, percent) {
    const value = Math.max(0, Math.min(100, Math.round(percent)));
    setProgressByChapter(current => {
      const next = { ...current, [id]: value };
      readerStorage.setItem("story-room-reading-progress-v1", JSON.stringify(next));
      return next;
    });
    markRead(id);
  }
  function toggleBookmark(id) {
    setBookmarkedIds(current => {
      const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id];
      readerStorage.setItem("story-room-bookmarks-v1", JSON.stringify(next));
      return next;
    });
  }
  function editChapter(c) { setDraft({ id: c.id, chapter_number: c.chapter_number, title: c.title, content: c.content, status: c.status }); window.scrollTo(0,0); }

  async function signIn(e) {
    e.preventDefault();
    if (!supabase) return setNotice("Connect your Supabase project first. See SETUP.md.");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setNotice(error ? error.message : "Signed in.");
    if (!error) { await loadAdminChapters(); await loadAdminComments(); go("/admin"); }
  }

  async function saveChapter(e, publish = false) {
    e?.preventDefault();
    if (!supabase) return setNotice("Connect Supabase before publishing. See SETUP.md.");
    setSaving(true);
    const payload = {
      chapter_number: Number(draft.chapter_number),
      title: draft.title.trim(),
      content: draft.content,
      status: publish ? "published" : draft.status,
      published_at: publish ? new Date().toISOString() : null
    };
    const query = draft.id
      ? supabase.from("chapters").update(payload).eq("id", draft.id)
      : supabase.from("chapters").insert(payload);
    const { error } = await query;
    setSaving(false);
    if (error) setNotice(error.message);
    else {
      setNotice(publish ? "Chapter published." : "Draft saved.");
      setDraft({ id: null, chapter_number: "", title: "", content: "", status: "draft" });
      await loadAdminChapters();
    }
  }

  async function deleteChapter(id) {
    if (!confirm("Delete this chapter? This cannot be undone.")) return;
    const { error } = await supabase.from("chapters").delete().eq("id", id);
    setNotice(error ? error.message : "Chapter deleted.");
    await loadAdminChapters();
  }

  async function signOut() { await supabase.auth.signOut(); go("/"); }

  const isAdmin = route === "#/admin";
  const isLogin = route === "#/login";
  const isRead = route.startsWith("#/read/");
  const isConfigured = !!supabase;
  const chapterStatus = loading ? <p role="status" className="muted">Loading chapters…</p>
    : loadFailed ? <div role="alert">
      <p>Couldn’t load chapters. Check your connection and try again.</p>
      <button className="secondary" onClick={loadChapters}>Try again</button>
    </div> : null;

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go("/")}>{SITE_NAME}<span className="brand-dot">.</span></button>
      <nav><button onClick={() => go("/")}>Home</button><button onClick={() => go("/novel")}>The Novel</button><button onClick={() => go("/novel#chapters")}>Chapters</button><button onClick={() => go("/bookmarks")}>Bookmarks</button><button onClick={() => go("/progress")}>Reading progress</button></nav>
      <button className="admin-link" onClick={() => go(session ? "/admin" : "/login")}><LockKeyhole size={15}/><span>Author</span></button>
    </header>

    {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")}><X size={15}/></button></div>}
    {!isConfigured && <div className="setup-banner">Preview mode · Connect Supabase to publish chapters and make them available to readers. <a href="SETUP.md">Setup guide</a></div>}

    {isLogin && <main className="narrow page"><div className="eyebrow">PRIVATE AREA</div><h1>Author sign in</h1><p className="muted">Only the author account can manage chapters.</p><form className="panel form-stack" onSubmit={signIn}><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required /></label><button className="primary" type="submit">Sign in <ArrowRight size={16}/></button></form></main>}

    {isAdmin && <main className="page admin-page">
      <div className="page-heading"><div><div className="eyebrow">AUTHOR WORKSPACE</div><h1>Chapter manager</h1><p className="muted">Write, save privately, and publish when you're ready.</p></div>{session && <button className="ghost" onClick={signOut}><LogOut size={16}/> Sign out</button>}</div>
      {!session ? <div className="panel"><p>Please sign in to manage your chapters.</p><button className="primary" onClick={()=>go("/login")}>Author sign in</button></div> :
      <div className="admin-grid">
        {supabase && session?.user?.app_metadata?.role === "admin" && <ReaderAnalytics supabase={supabase} chapters={chapters}/> }
        <form className="panel form-stack" onSubmit={e=>saveChapter(e,false)}>
          <div className="panel-title"><Settings2 size={18}/><h2>{draft.id ? "Edit chapter" : "New chapter"}</h2></div>
          <div className="two-fields"><label>Chapter number<input type="number" min="1" value={draft.chapter_number} onChange={e=>setDraft({...draft,chapter_number:e.target.value})} required /></label><label>Status<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value})}><option value="draft">Draft</option><option value="published">Published</option></select></label></div>
          <label>Chapter title<input value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="e.g. The Quiet House" required /></label>
          <label>Chapter text<textarea className="chapter-editor" value={draft.content} onChange={e=>setDraft({...draft,content:e.target.value})} placeholder="Write or paste your chapter here..." required /></label>
          <div className="button-row"><button className="secondary" type="submit" disabled={saving}><Save size={16}/> Save draft</button><button className="primary" type="button" disabled={saving} onClick={()=>saveChapter(null,true)}><Send size={16}/> Publish</button></div>
          {draft.id && <button type="button" className="text-button" onClick={()=>setDraft({id:null,chapter_number:"",title:"",content:"",status:"draft"})}>Cancel editing</button>}
        </form>
        <section className="panel"><div className="panel-title"><BookOpen size={18}/><h2>All chapters</h2></div>{chapters.length === 0 ? <p className="muted">No chapters yet.</p> : chapters.map(c=><div className="manage-row" key={c.id}><div><strong>{String(c.chapter_number).padStart(2,"0")} · {c.title}</strong><small>{c.status}</small></div><div className="button-row"><button className="small-button" onClick={()=>editChapter(c)}>Edit</button><button className="small-button danger" onClick={()=>deleteChapter(c.id)}>Delete</button></div></div>)}</section>
        <section className="panel admin-comments">
          <div className="admin-comments-heading">
            <div className="panel-title"><UserRound size={18}/><h2>Manage comments</h2><span className="pending-count">{adminComments.filter(c=>c.status==="approved"&&!c.is_author_reply).length} public</span></div>
            <p className="muted">Reader comments appear immediately. Reply or delete them whenever you need to.</p>
          </div>
          {adminComments.length === 0 ? <p className="muted empty-comments">No comments yet.</p> : adminComments.map(c => <div className="admin-comment" key={c.id}>
            <div className="comment-meta"><strong>{c.author_name}{c.is_author_reply ? " · Author" : ""}</strong><span className={"comment-status status-"+c.status}>{c.status==="approved" ? "Public" : "Not public"}</span><time>{new Date(c.created_at).toLocaleString()}</time></div>
            <small className="muted">{chapters.find(ch=>ch.id===c.chapter_id)?.title || "Chapter"}</small>
            <p>{c.body}</p>
            <div className="button-row comment-actions">
              <button className="small-button danger" onClick={()=>removeComment(c.id)}>Delete</button>
            </div>
            {!c.is_author_reply && c.status==="approved" && <div className="reply-box"><textarea value={replyDrafts[c.id] || ""} onChange={e=>setReplyDrafts(old=>({...old,[c.id]:e.target.value}))} placeholder="Write an author reply..." rows="2"/><button className="secondary" onClick={()=>sendAuthorReply(c)}><Send size={14}/> Reply</button></div>}
          </div>)}
        </section>
      </div>}
    </main>}

    {!isLogin && !isAdmin && !isRead && !isNovel && route !== "#/bookmarks" && route !== "#/progress" && <main>
      <section className="hero">
        <div className="hero-copy"><div className="eyebrow">AN ORIGINAL STORY BY {AUTHOR_NAME.toUpperCase()}</div><h1>Some stories<br/><em>stay with you.</em></h1><p>{NOVEL_TAGLINE} Step into the world, meet its characters, and follow every new chapter.</p><div className="hero-actions"><button className="primary" onClick={()=>go("/novel")}>Explore the novel <ArrowRight size={17}/></button>{lastRead && <button className="secondary" onClick={()=>go("/read/"+lastRead)}>Continue reading <BookOpen size={16}/></button>}</div></div>
        <div className="hero-art"><div className="art-glow"></div><figure className="cover-figure"><img className="cover-image hero-cover-image" src="/cover.png" alt="The Weight of a Touch novel cover" width="1024" height="1536" /><figcaption className="cover-caption">{NOVEL_COVER_QUOTE}</figcaption></figure></div>
        <div className="hero-grain"></div>
      </section>
      <section className="featured section-wrap"><div className="section-kicker">THE FEATURED NOVEL</div><div className="featured-row"><div><h2>{NOVEL_TITLE}</h2><p className="muted">{NOVEL_DESCRIPTION}</p><button className="text-link" onClick={()=>go("/novel")}>Discover the story <ChevronRight size={16}/></button></div><div className="feature-stat"><strong>{chapterStatus ? "—" : sorted.length}</strong><span>CHAPTERS PUBLISHED</span></div></div></section>
      <section className="latest section-wrap"><div className="section-head"><div><div className="section-kicker">THE READING LIST</div><h2>Latest chapters</h2></div><button className="text-link" onClick={()=>go("/novel#chapters")}>All chapters <ArrowRight size={16}/></button></div>
        {chapterStatus || (sorted.length === 0 ? <p className="muted">The first chapter is coming soon.</p> : sorted.slice(-3).reverse().map(c=><ChapterRow key={c.id} chapter={c} onClick={()=>go("/read/"+c.id)}/>))}
      </section>
    </main>}

    {route === "#/progress" && <main className="page novel-page"><button className="back-link" onClick={() => go("/novel")}><ArrowLeft size={15}/> Back to novel</button><div className="section-kicker">YOUR READING JOURNEY</div><h1>Reading progress</h1><p className="muted">Your progress is saved privately in this browser. No account needed.</p><section className="chapter-list">{chapterStatus || (sorted.length ? sorted.map(c => { const percent = progressByChapter[c.id] || 0; return <div className="progress-row" key={c.id}><div className="progress-row-top"><div><strong>{String(c.chapter_number).padStart(2,"0")} · {c.title}</strong><small>{percent >= 100 ? "Completed" : percent > 0 ? "In progress" : "Not started"}</small></div><span>{percent}%</span></div><div className="progress-track"><div className="progress-fill" style={{width: percent + "%"}} /></div><button className="text-link" onClick={() => go("/read/"+c.id)}>{percent > 0 && percent < 100 ? "Continue chapter" : percent >= 100 ? "Read again" : "Start chapter"} <ArrowRight size={15}/></button></div>; }) : <p className="muted">Published chapters will appear here.</p>)}</section></main>}

    {route === "#/bookmarks" && <main className="page novel-page"><button className="back-link" onClick={() => go("/novel")}><ArrowLeft size={15}/> Back to novel</button><div className="section-kicker">YOUR READING LIST</div><h1>Bookmarked chapters</h1><p className="muted">Your saved chapters are kept on this browser. No account needed.</p><section className="chapter-list">{chapterStatus || (sorted.filter(c => bookmarkedIds.includes(c.id)).length ? sorted.filter(c => bookmarkedIds.includes(c.id)).map(c => <div className="bookmark-row" key={c.id}><ChapterRow chapter={c} onClick={() => go("/read/"+c.id)}/><button className="small-button" onClick={() => toggleBookmark(c.id)}>Remove</button></div>) : <p className="muted">You haven’t bookmarked any chapters yet. Open a chapter and tap the bookmark button to save it here.</p>)}</section></main>}

    {isNovel && <main className="page novel-page"><button className="back-link" onClick={()=>go("/")}><ArrowLeft size={15}/> Home</button><div className="novel-hero"><figure className="cover-figure"><img className="cover-image novel-cover-image" src="/cover.png" alt="The Weight of a Touch novel cover" width="1024" height="1536" /><figcaption className="cover-caption">{NOVEL_COVER_QUOTE}</figcaption></figure><div><div className="eyebrow">THE FEATURED NOVEL</div><h1>{NOVEL_TITLE}</h1><p className="muted">{NOVEL_DESCRIPTION}</p><div className="meta-line">{!chapterStatus && <>{sorted.length} chapters <span>•</span> </>}Ongoing <span>•</span> Read free</div><button className="primary" disabled={!!chapterStatus || !sorted.length} onClick={()=>sorted[0] && go("/read/"+sorted[0].id)}>Start reading <BookOpen size={16}/></button></div></div><section id="chapters" className="chapter-list"><div className="section-head"><div><div className="section-kicker">FOLLOW THE STORY</div><h2>Chapters</h2></div><span className="muted">{!chapterStatus && sorted.length + " published"}</span></div>{chapterStatus || (sorted.length ? sorted.map(c=><ChapterRow key={c.id} chapter={c} onClick={()=>go("/read/"+c.id)}/>) : <p className="muted">No chapters have been published yet.</p>)}</section></main>}

    {isRead && <main className={readingTheme === "light" ? "reader-page theme-light" : "reader-page"}>
      {chapterStatus ? <div className="narrow page">{chapterStatus}</div> : !currentChapter ? <div className="narrow page"><p className="muted">This chapter isn't available. It may not have been published yet.</p><button className="secondary" onClick={()=>go("/novel")}>Back to chapters</button></div> :
      <><div className="reader-toolbar"><button className="back-link" onClick={()=>go("/novel")}><ArrowLeft size={15}/> Chapters</button><div className="reader-controls"><div className="font-controls"><span>A</span><button aria-label="Decrease text size" onClick={()=>setFontSize(Math.max(15,fontSize-1))}>−</button><button aria-label="Increase text size" onClick={()=>setFontSize(Math.min(25,fontSize+1))}>+</button></div><button className="theme-toggle" onClick={()=>setReadingTheme(current=>{const next=current==="dark"?"light":"dark";readerStorage.setItem("story-room-reading-theme-v1",next);return next;})}>{readingTheme==="dark"?"Light page":"Dark page"}</button></div></div>
      <article className="reading-column"><div className="eyebrow">CHAPTER {String(currentChapter.chapter_number).padStart(2,"0")}</div><h1>{currentChapter.title}</h1><button className={bookmarkedIds.includes(currentChapter.id) ? "bookmark-button saved" : "bookmark-button"} onClick={() => toggleBookmark(currentChapter.id)}><Bookmark size={16} fill={bookmarkedIds.includes(currentChapter.id) ? "currentColor" : "none"}/>{bookmarkedIds.includes(currentChapter.id) ? "Bookmarked" : "Bookmark this chapter"}</button><div className="reading-divider"></div><div className="prose" style={{fontSize:fontSize}}><ReactMarkdown>{currentChapter.content}</ReactMarkdown></div><div className="end-mark">✦</div><div className="reader-bottom"><button className="text-link" onClick={()=>{const i=sorted.findIndex(c=>String(c.id)===String(currentChapter.id)); if(sorted[i-1]) {markRead(sorted[i-1].id);go("/read/"+sorted[i-1].id)} else go("/novel")}}><ArrowLeft size={16}/> Previous chapter</button><span>END OF CHAPTER</span><button className="text-link" onClick={()=>{const i=sorted.findIndex(c=>String(c.id)===String(currentChapter.id)); if(sorted[i+1]) {markRead(sorted[i+1].id);go("/read/"+sorted[i+1].id)} else go("/novel")}}>Next chapter <ArrowRight size={16}/></button></div>
      <section className="reader-interactions">
        <div className="like-row"><div><div className="section-kicker">ENJOYED THIS CHAPTER?</div><p className="muted">Leave a little appreciation for the story.</p></div><button className={liked ? "like-button liked" : "like-button"} onClick={toggleLike}><span>♥</span> {liked ? "Liked" : "Like"} · {likesCount}</button></div>
        <div className="comments-heading"><div className="section-kicker">THE READING ROOM</div><h2>Comments <span>({readerComments.filter(c=>!c.is_author_reply).length})</span></h2><p className="muted">Share what you thought. No account needed. Comments appear immediately.</p></div>
        <form className="comment-form" onSubmit={submitComment}><label>Your name<input maxLength="40" value={commentName} onChange={e=>setCommentName(e.target.value)} placeholder="Display name" required/></label><label>Your comment<textarea maxLength="2000" rows="4" value={commentBody} onChange={e=>setCommentBody(e.target.value)} placeholder="What did you think of this chapter?" required/></label><button className="primary" type="submit" disabled={submittingComment}><Send size={15}/> {submittingComment ? "Posting…" : "Post comment"}</button></form>
        <div className="public-comments">{readerComments.filter(c=>!c.is_author_reply).length === 0 ? <p className="muted">No comments yet. Be the first to share your thoughts.</p> : readerComments.filter(c=>!c.is_author_reply).map(c=><React.Fragment key={c.id}><div className="public-comment"><div className="comment-meta"><strong>{c.author_name}</strong><time>{new Date(c.created_at).toLocaleDateString()}</time></div><p>{c.body}</p></div>{readerComments.filter(reply=>reply.is_author_reply&&reply.parent_id===c.id).map(reply=><div className="public-comment author-reply" key={reply.id}><div className="comment-meta"><strong>{reply.author_name}</strong><span className="author-label">AUTHOR</span><time>{new Date(reply.created_at).toLocaleDateString()}</time></div><p>{reply.body}</p></div>)}</React.Fragment>)}</div>
      </section></article></>}
    </main>}

    <footer className="footer"><div className="footer-brand">{SITE_NAME}<span className="brand-dot">.</span></div><span>One chapter at a time.</span><button onClick={()=>go("/login")} className="footer-admin">Author access</button></footer>
  </div>;
}

function ChapterRow({chapter,onClick}) {
  return <button className="chapter-row" onClick={onClick}><span className="chapter-number">{String(chapter.chapter_number).padStart(2,"0")}</span><span className="chapter-name"><strong>{chapter.title}</strong><small>Chapter {chapter.chapter_number}</small></span><ChevronRight size={18}/></button>;
}

export default App;
