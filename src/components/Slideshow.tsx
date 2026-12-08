import {useEffect, useMemo, useState} from "react";
import {Dialog, DialogPanel, DialogTitle} from "@headlessui/react";
import {ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon, XMarkIcon} from "@heroicons/react/24/solid";
import {ResultBadge} from "./ui.tsx";
import {Miss} from "../lib/game.ts";

const DELAY = 4000;

// Diaporama plein écran : toutes les photos de toutes les miss, les unes après les autres.
const Slideshow = ({open, onClose, misses}: { open: boolean, onClose: () => void, misses: Miss[] }) => {
    const slides = useMemo(
        () => misses.flatMap((miss) => miss.photos.map((src, n) => ({miss, src, n, of: miss.photos.length}))),
        [misses],
    );
    const [index, setIndex] = useState(0);
    const [playing, setPlaying] = useState(true);

    useEffect(() => {
        if (open) {
            setIndex(0);
            setPlaying(true);
        }
    }, [open]);

    const count = slides.length;
    const move = (step: number) => setIndex((i) => (i + step + count) % count);

    useEffect(() => {
        if (!open || !playing || count < 2) return;
        const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), DELAY);
        return () => window.clearTimeout(timer);
    }, [open, playing, index, count]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "ArrowRight") setIndex((i) => (i + 1) % count);
            if (event.key === "ArrowLeft") setIndex((i) => (i - 1 + count) % count);
            if (event.key === " ") {
                event.preventDefault();
                setPlaying((p) => !p);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, count]);

    const slide = slides[Math.min(index, count - 1)];
    const control = "inline-flex size-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20";

    return (
        <Dialog open={open && count > 0} onClose={onClose} className="relative z-50">
            <div className="fixed inset-0 bg-wine-950"/>
            <DialogPanel className="fixed inset-0 flex flex-col pt-[env(safe-area-inset-top)] text-white">
                {slide && <>
                    <div className="h-1 bg-white/10">
                        <div className="h-full bg-gold-400 transition-all duration-300" style={{width: `${((index + 1) / count) * 100}%`}}/>
                    </div>
                    <div className="relative min-h-0 flex-1">
                        <img key={slide.src} alt="" src={slide.src} className="absolute inset-0 size-full object-contain"/>
                        <button type="button" aria-label="Photo précédente" onClick={() => move(-1)} className="absolute inset-y-0 left-0 w-1/3"/>
                        <button type="button" aria-label="Photo suivante" onClick={() => move(1)} className="absolute inset-y-0 right-0 w-1/3"/>
                        <button type="button" aria-label="Fermer le diaporama" onClick={onClose} className={control + " absolute right-3 top-3 !bg-wine-950/60"}>
                            <XMarkIcon className="size-6"/>
                        </button>
                    </div>
                    <div className="flex items-center gap-3 bg-gradient-to-t from-wine-950 to-wine-900 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
                        <div className="min-w-0 flex-1" aria-live={playing ? "off" : "polite"}>
                            <DialogTitle className="truncate font-display text-xl font-bold text-gold-300">Miss {slide.miss.region}</DialogTitle>
                            <p className="truncate text-sm text-white/80">
                                {slide.miss.name}{slide.miss.age ? `, ${slide.miss.age} ans` : ""}
                                {slide.of > 1 && <span className="text-white/50"> · photo {slide.n + 1}/{slide.of}</span>}
                            </p>
                            {slide.miss.field && <ResultBadge result={slide.miss.field} className="mt-1"/>}
                        </div>
                        <button type="button" aria-label="Photo précédente" onClick={() => move(-1)} className={control + " hidden sm:inline-flex"}>
                            <ChevronLeftIcon className="size-6"/>
                        </button>
                        <button type="button" aria-label={playing ? "Mettre en pause" : "Reprendre la lecture"} onClick={() => setPlaying((p) => !p)} className={control}>
                            {playing ? <PauseIcon className="size-6"/> : <PlayIcon className="size-6"/>}
                        </button>
                        <button type="button" aria-label="Photo suivante" onClick={() => move(1)} className={control + " hidden sm:inline-flex"}>
                            <ChevronRightIcon className="size-6"/>
                        </button>
                    </div>
                </>}
            </DialogPanel>
        </Dialog>
    );
}

export default Slideshow;
