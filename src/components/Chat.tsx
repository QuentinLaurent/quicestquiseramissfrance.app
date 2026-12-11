import {FormEvent, useCallback, useEffect, useMemo, useRef, useState} from "react";
import {ChatBubbleLeftRightIcon, ChevronDownIcon, ChevronUpIcon, GifIcon, PaperAirplaneIcon, XMarkIcon} from "@heroicons/react/24/solid";
import {FaceSmileIcon} from "@heroicons/react/24/outline";
import {Avatar} from "./ui.tsx";
import {Gif, giphyKey, searchGifs} from "../lib/giphy.ts";
import {supabase} from "../lib/supabase.ts";

interface Message {
    id: number;
    player_id: string;
    name: string;
    body: string;
    gif_url: string | null;
    created_at: string;
}

interface Reaction {
    message_id: number;
    emoji: string;
    total: number;
    mine: boolean;
}

// Même liste que côté base (fonction mf_chat_react).
const EMOJIS = ["👍", "😂", "😮", "😭", "🔥", "❤️"];

interface Props {
    token: string;
    me: { id: string, name: string };
    onSessionLost: () => void;
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", {hour: "2-digit", minute: "2-digit"});

const readKey = (playerId: string) => `qcqsmf.chat.read.${playerId}`;

const storedLastRead = (playerId: string): number => {
    try {
        return Number(localStorage.getItem(readKey(playerId))) || 0;
    } catch {
        return 0;
    }
}

// Tchat flottant : une barre repliée en bas de l'écran, qui se déplie en panneau.
const Chat = ({token, me, onSessionLost}: Props) => {
    const [open, setOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [reactions, setReactions] = useState<Reaction[]>([]);
    const [reactFor, setReactFor] = useState<number | null>(null);
    const [lastRead, setLastRead] = useState(() => storedLastRead(me.id));
    const [draft, setDraft] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [gifOpen, setGifOpen] = useState(false);
    const [gifQuery, setGifQuery] = useState("");
    const [gifs, setGifs] = useState<Gif[]>([]);
    const [gifNext, setGifNext] = useState<number | undefined>();
    const [gifBusy, setGifBusy] = useState(false);
    const [gifError, setGifError] = useState<string | null>(null);
    const lastId = useRef(0);
    const loading = useRef(false);
    const list = useRef<HTMLOListElement>(null);
    const input = useRef<HTMLInputElement>(null);

    const load = useCallback(async () => {
        if (loading.current) return;
        loading.current = true;
        try {
            const {data, error} = await supabase.rpc('mf_chat_list', {p_token: token, p_after: lastId.current});
            if (error) {
                if (error.code === '28000') onSessionLost();
                return;
            }
            setLoaded(true);
            const fresh = (data as Message[]).filter((m) => m.id > lastId.current);
            if (fresh.length) {
                lastId.current = fresh[fresh.length - 1].id;
                setMessages((previous) => [...previous, ...fresh]);
            }
            const reacted = await supabase.rpc('mf_chat_reactions', {p_token: token});
            if (!reacted.error) setReactions(reacted.data as Reaction[]);
        } finally {
            loading.current = false;
        }
    }, [token, onSessionLost]);

    // Chargement, suivi en direct du signal « nouveau message », et filet de sécurité périodique.
    useEffect(() => {
        load();
        const channel = supabase.channel('mf-chat')
            .on('postgres_changes', {event: '*', schema: 'public', table: 'mf_chat_state'}, () => load())
            .subscribe();
        const timer = window.setInterval(load, 20000);
        const onVisible = () => {
            if (document.visibilityState === "visible") load();
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            supabase.removeChannel(channel);
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisible);
        }
    }, [load]);

    const newest = messages.length ? messages[messages.length - 1].id : 0;
    const unread = useMemo(
        () => messages.filter((m) => m.id > lastRead && m.player_id !== me.id).length,
        [messages, lastRead, me.id],
    );

    // Panneau ouvert : tout est lu, et la liste reste calée en bas.
    useEffect(() => {
        if (!open) return;
        if (newest > lastRead) {
            setLastRead(newest);
            try {
                localStorage.setItem(readKey(me.id), String(newest));
            } catch {
                // stockage indisponible : la pastille reviendra au prochain chargement
            }
        }
        const el = list.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [open, newest, lastRead, me.id, gifOpen]);

    const send = async (body: string, gif: string | null) => {
        if (sending || (!body.trim() && !gif)) return;
        setSending(true);
        setError(null);
        const {error} = await supabase.rpc('mf_chat_send', {p_token: token, p_body: body, p_gif: gif});
        setSending(false);
        if (error) {
            if (error.code === '28000') onSessionLost();
            setError(error.message || "Le message n'est pas parti.");
            return;
        }
        if (!gif) setDraft("");
        await load();
    }

    const react = async (messageId: number, emoji: string) => {
        setReactFor(null);
        const {error} = await supabase.rpc('mf_chat_react', {p_token: token, p_message: messageId, p_emoji: emoji});
        if (error) {
            if (error.code === '28000') onSessionLost();
            setError(error.message || "La réaction n'est pas partie.");
            return;
        }
        await load();
    }

    const submit = (event: FormEvent) => {
        event.preventDefault();
        send(draft, null).then(() => input.current?.focus());
    }

    // Recherche de GIF, déclenchée peu après la dernière frappe.
    useEffect(() => {
        if (!gifOpen) return;
        let cancelled = false;
        const timer = window.setTimeout(async () => {
            setGifBusy(true);
            setGifError(null);
            try {
                const result = await searchGifs(gifQuery);
                if (cancelled) return;
                setGifs(result.gifs);
                setGifNext(result.next);
            } catch {
                if (!cancelled) setGifError("Les GIF sont indisponibles pour le moment.");
            } finally {
                if (!cancelled) setGifBusy(false);
            }
        }, 350);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        }
    }, [gifOpen, gifQuery]);

    const moreGifs = async () => {
        if (gifNext === undefined || gifBusy) return;
        setGifBusy(true);
        try {
            const result = await searchGifs(gifQuery, gifNext);
            setGifs((previous) => [...previous, ...result.gifs]);
            setGifNext(result.next);
        } catch {
            setGifError("Les GIF sont indisponibles pour le moment.");
        } finally {
            setGifBusy(false);
        }
    }

    const pickGif = (gif: Gif) => {
        setGifOpen(false);
        send("", gif.url);
    }

    const last = messages[messages.length - 1];
    const preview = last
        ? `${last.player_id === me.id ? "Vous" : last.name} : ${last.gif_url ? "GIF" : last.body}`
        : loaded ? "Lancez la discussion" : "Chargement…";

    if (!open) {
        return (
            <button type="button" onClick={() => setOpen(true)} aria-expanded="false"
                    aria-label={unread ? `Ouvrir le tchat, ${unread} message${unread > 1 ? "s" : ""} non lu${unread > 1 ? "s" : ""}` : "Ouvrir le tchat"}
                    className="fixed inset-x-3 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-3 rounded-2xl bg-wine-900 px-3 py-2.5 text-left text-white shadow-lg ring-1 ring-gold-400/40 transition active:scale-[0.99] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-80">
                <span className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-wine-950">
                    <ChatBubbleLeftRightIcon className="size-5"/>
                    {unread > 0 && <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-5 text-white ring-2 ring-wine-900">
                        {unread > 9 ? "9+" : unread}
                    </span>}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gold-300">Tchat{unread > 0 && <span className="ml-2 font-semibold text-white">{unread} nouveau{unread > 1 ? "x" : ""}</span>}</span>
                    <span className="block truncate text-xs text-white/70">{preview}</span>
                </span>
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10">
                    <ChevronUpIcon className="size-5"/>
                </span>
            </button>
        );
    }

    return (
        <>
            <button type="button" aria-label="Replier le tchat" onClick={() => setOpen(false)}
                    className="fixed inset-0 z-40 bg-wine-950/50 sm:hidden"/>
            <section aria-label="Tchat"
                     className="fixed inset-x-0 bottom-0 z-40 flex h-[78dvh] flex-col overflow-hidden rounded-t-3xl bg-ivory shadow-2xl ring-1 ring-black/10 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[34rem] sm:max-h-[calc(100dvh-6rem)] sm:w-96 sm:rounded-3xl">
                <button type="button" onClick={() => setOpen(false)} aria-expanded="true"
                        className="flex items-center gap-3 bg-wine-900 px-4 py-3 text-left text-white">
                    <ChatBubbleLeftRightIcon className="size-5 text-gold-300"/>
                    <span className="flex-1 font-display text-lg font-bold text-gold-300">Tchat</span>
                    <span className="text-xs text-white/70">Replier</span>
                    <ChevronDownIcon className="size-5"/>
                </button>

                {gifOpen
                    ? <div className="flex min-h-0 flex-1 flex-col p-3">
                        <div className="flex items-center gap-2">
                            <input type="search" autoFocus placeholder="Chercher un GIF" aria-label="Chercher un GIF" value={gifQuery}
                                   onChange={(e) => setGifQuery(e.currentTarget.value)} className="field"/>
                            <button type="button" onClick={() => setGifOpen(false)} aria-label="Fermer les GIF"
                                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-wine-700 hover:bg-wine-50">
                                <XMarkIcon className="size-6"/>
                            </button>
                        </div>
                        {gifError && <p role="alert" className="mt-2 text-sm text-red-700">{gifError}</p>}
                        {/* La zone qui défile enveloppe la grille : si la grille était elle-même l'élément
                            flexible, Safari écraserait ses lignes et les vignettes se chevaucheraient. */}
                        <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
                            <div className="grid grid-cols-3 gap-1.5">
                                {gifs.map((gif) => (
                                    <button key={gif.id} type="button" onClick={() => pickGif(gif)} aria-label={gif.description}
                                            className="relative block w-full overflow-hidden rounded-xl bg-wine-100 pb-[100%]">
                                        <img alt="" src={gif.preview} loading="lazy" className="absolute inset-0 size-full object-cover"/>
                                    </button>
                                ))}
                            </div>
                            {!gifBusy && !gifError && gifs.length === 0 && <p className="py-6 text-center text-sm text-ink/60">Aucun GIF trouvé.</p>}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold tracking-wide text-ink/50">Powered by GIPHY</span>
                            {gifNext !== undefined && <button type="button" onClick={moreGifs} disabled={gifBusy} className="btn-ghost !min-h-9 !px-4">
                                Plus de GIF
                            </button>}
                        </div>
                    </div>
                    : <>
                        <ol ref={list} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-3" aria-live="polite">
                            {messages.length === 0 && <li className="py-10 text-center text-sm text-ink/60">
                                {loaded ? "Personne n'a encore écrit. À vous d'ouvrir le bal !" : "Chargement…"}
                            </li>}
                            {messages.map((m, i) => {
                                const mine = m.player_id === me.id;
                                const grouped = i > 0 && messages[i - 1].player_id === m.player_id;
                                return (
                                    <li key={m.id} className={"flex items-end gap-2 " + (mine ? "flex-row-reverse" : "")}>
                                        {!mine && (grouped ? <span className="w-7 shrink-0"/> : <Avatar name={m.name} playerId={m.player_id} className="!size-7 !text-sm"/>)}
                                        <div className={"max-w-[78%] " + (mine ? "text-right" : "")}>
                                            {!mine && !grouped && <p className="mb-0.5 px-1 text-xs font-semibold text-wine-700">{m.name}</p>}
                                            {m.gif_url && <img alt="GIF" src={m.gif_url} loading="lazy" className="inline-block max-h-40 max-w-full rounded-2xl bg-wine-100"/>}
                                            {m.body && <p className={"inline-block whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-left text-sm "
                                                + (mine ? "bg-wine-600 text-white" : "bg-white text-ink shadow-sm ring-1 ring-black/5")}>
                                                {m.body}
                                            </p>}
                                            <div className={"mt-1 flex flex-wrap items-center gap-1 " + (mine ? "justify-end" : "")}>
                                                {reactions.filter((r) => r.message_id === m.id).map((r) => (
                                                    <button key={r.emoji} type="button" onClick={() => react(m.id, r.emoji)} aria-pressed={r.mine}
                                                            aria-label={`${r.emoji} ${r.total}${r.mine ? ", retirer ma réaction" : ", réagir aussi"}`}
                                                            className={"inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs font-semibold tabular-nums "
                                                                + (r.mine ? "bg-gold-100 text-wine-900 ring-1 ring-gold-400" : "bg-white text-ink/70 ring-1 ring-black/10")}>
                                                        <span className="text-sm leading-none">{r.emoji}</span>{r.total}
                                                    </button>
                                                ))}
                                                <button type="button" onClick={() => setReactFor(reactFor === m.id ? null : m.id)}
                                                        aria-expanded={reactFor === m.id} aria-label="Réagir à ce message"
                                                        className="inline-flex size-7 items-center justify-center rounded-full text-ink/40 hover:bg-wine-50 hover:text-wine-700">
                                                    <FaceSmileIcon className="size-5"/>
                                                </button>
                                                <span className="px-1 text-[10px] text-ink/40">{timeOf(m.created_at)}</span>
                                            </div>
                                            {reactFor === m.id && <div role="group" aria-label="Choisir une réaction"
                                                                       className="mt-1 inline-flex gap-0.5 rounded-full bg-white p-1 shadow-md ring-1 ring-black/10">
                                                {EMOJIS.map((emoji) => (
                                                    <button key={emoji} type="button" onClick={() => react(m.id, emoji)} aria-label={`Réagir avec ${emoji}`}
                                                            className="inline-flex size-9 items-center justify-center rounded-full text-xl leading-none hover:bg-wine-50 active:scale-90">
                                                        {emoji}
                                                    </button>
                                                ))}
                                            </div>}
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                        {error && <p role="alert" className="px-4 pb-1 text-xs text-red-700">{error}</p>}
                        <form onSubmit={submit} className="flex items-center gap-2 border-t border-wine-100 bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
                            {giphyKey && <button type="button" onClick={() => setGifOpen(true)} aria-label="Envoyer un GIF"
                                                 className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-wine-700 hover:bg-wine-50">
                                <GifIcon className="size-7"/>
                            </button>}
                            <input ref={input} value={draft} maxLength={500} placeholder="Votre message" aria-label="Votre message" autoComplete="off"
                                   enterKeyHint="send" onChange={(e) => setDraft(e.currentTarget.value)} className="field"/>
                            <button type="submit" disabled={sending || !draft.trim()} aria-label="Envoyer"
                                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-wine-600 text-white disabled:opacity-40">
                                <PaperAirplaneIcon className="size-5"/>
                            </button>
                        </form>
                    </>}
            </section>
        </>
    );
}

export default Chat;
