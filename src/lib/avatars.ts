import {createContext} from "react";

// Photos de profil connues, par identifiant de joueur (adresses « data: » prêtes à afficher).
export const AvatarContext = createContext<Record<string, string>>({});

const SIZE = 160;

// Recadre la photo choisie en carré, la réduit et la convertit en JPEG léger.
export const fileToAvatar = async (file: File): Promise<string> => {
    const bitmap = await createImageBitmap(file, {imageOrientation: "from-image"});
    try {
        const side = Math.min(bitmap.width, bitmap.height);
        const canvas = document.createElement("canvas");
        canvas.width = SIZE;
        canvas.height = SIZE;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas indisponible");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, SIZE, SIZE);
        context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
        return canvas.toDataURL("image/jpeg", 0.82);
    } finally {
        bitmap.close();
    }
}
