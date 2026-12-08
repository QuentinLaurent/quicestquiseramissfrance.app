import {useRef, useState} from "react";
import {ChevronLeftIcon, ChevronRightIcon} from "@heroicons/react/20/solid";

interface Props {
    photos: string[];
    label: string;
    className?: string;
    // Version vignette (liste) : flèches au survol, points non cliquables, pas de compteur.
    compact?: boolean;
    // Appelé au clic sur une photo (un glissement ne déclenche pas de clic).
    onOpen?: () => void;
}

// Carrousel de photos : glissement au doigt, flèches et points de repère.
const Carousel = ({photos, label, className = "", compact = false, onOpen}: Props) => {
    const track = useRef<HTMLDivElement>(null);
    const [index, setIndex] = useState(0);

    const go = (next: number) => {
        const el = track.current;
        if (!el) return;
        el.scrollTo({left: Math.max(0, Math.min(photos.length - 1, next)) * el.clientWidth, behavior: "smooth"});
    }

    const onScroll = () => {
        const el = track.current;
        if (el && el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
    }

    const arrow = compact
        ? "absolute top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-wine-800 shadow transition sm:inline-flex sm:opacity-0 sm:group-hover/carousel:opacity-100 disabled:!opacity-0"
        : "absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-wine-800 shadow disabled:opacity-0 sm:inline-flex";
    const dot = (i: number) => "rounded-full shadow transition-all " + (compact
        ? "h-1.5 " + (i === index ? "w-3.5 bg-gold-300" : "w-1.5 bg-white/70")
        : "h-2 " + (i === index ? "w-5 bg-gold-300" : "w-2 bg-white/70"));

    return (
        <div className={"group/carousel relative overflow-hidden rounded-2xl bg-wine-100 " + className} role="group" aria-roledescription="carrousel" aria-label={label}>
            <div ref={track} onScroll={onScroll}
                 className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {photos.map((src, i) => (
                    <img key={src} alt={`${label}, photo ${i + 1} sur ${photos.length}`} src={src} loading={i === 0 ? "eager" : "lazy"}
                         onClick={onOpen}
                         className={"aspect-[3/4] w-full shrink-0 snap-center object-cover object-top" + (onOpen ? " cursor-pointer" : "")}/>
                ))}
            </div>
            {photos.length > 1 && <>
                <button type="button" aria-label="Photo précédente" disabled={index === 0} onClick={() => go(index - 1)} className={arrow + " left-2"}>
                    <ChevronLeftIcon className={compact ? "size-5" : "size-6"}/>
                </button>
                <button type="button" aria-label="Photo suivante" disabled={index === photos.length - 1} onClick={() => go(index + 1)} className={arrow + " right-2"}>
                    <ChevronRightIcon className={compact ? "size-5" : "size-6"}/>
                </button>
                {compact
                    ? <div aria-hidden="true" className="pointer-events-none absolute bottom-3 right-2 z-10 flex gap-1">
                        {photos.map((src, i) => <span key={src} className={dot(i)}/>)}
                    </div>
                    : <>
                        <span className="absolute right-2 top-2 rounded-full bg-wine-950/70 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
                            {index + 1}/{photos.length}
                        </span>
                        <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
                            {photos.map((src, i) => (
                                <button key={src} type="button" aria-label={`Photo ${i + 1}`} aria-current={i === index} onClick={() => go(i)} className={dot(i)}/>
                            ))}
                        </div>
                    </>}
            </>}
        </div>
    );
}

export default Carousel;
