import {ChangeEvent, useRef, useState} from "react";
import Sheet from "./Sheet.tsx";
import {Avatar} from "./ui.tsx";
import {fileToAvatar} from "../lib/avatars.ts";

interface Props {
    open: boolean;
    onClose: () => void;
    me: { id: string, name: string };
    hasPhoto: boolean;
    // Enregistre la photo (null pour la retirer) ; renvoie un message d'erreur, ou null si tout va bien.
    save: (image: string | null) => Promise<string | null>;
}

const Profile = ({open, onClose, me, hasPhoto, save}: Props) => {
    const file = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const store = async (image: string | null) => {
        setBusy(true);
        setError(await save(image));
        setBusy(false);
    }

    const choose = async (event: ChangeEvent<HTMLInputElement>) => {
        const picked = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!picked) return;
        setError(null);
        let image: string;
        try {
            image = await fileToAvatar(picked);
        } catch {
            setError("Cette image n'a pas pu être lue. Essayez une photo JPEG ou PNG.");
            return;
        }
        await store(image);
    }

    return (
        <Sheet open={open} onClose={onClose} title="Ma photo de profil" subtitle="Visible par les autres joueurs dans le tchat et le classement.">
            <div className="flex flex-col items-center gap-4 pb-2">
                <Avatar name={me.name} playerId={me.id} className="!size-28 !text-5xl ring-4 ring-gold-300"/>
                <p className="font-display text-xl font-bold text-wine-900">{me.name}</p>
                <input ref={file} type="file" accept="image/*" onChange={choose} className="sr-only" aria-label="Choisir une photo de profil" tabIndex={-1}/>
                <button type="button" disabled={busy} onClick={() => file.current?.click()} className="btn-primary w-full max-w-xs">
                    {busy ? "Enregistrement…" : hasPhoto ? "Changer de photo" : "Choisir une photo"}
                </button>
                {hasPhoto && <button type="button" disabled={busy} onClick={() => store(null)} className="btn-ghost w-full max-w-xs">
                    Retirer la photo
                </button>}
                {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
                <p className="text-center text-xs text-ink/50">La photo est recadrée en carré et réduite avant l'envoi.</p>
            </div>
        </Sheet>
    );
}

export default Profile;
