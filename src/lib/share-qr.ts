import { formatPaise } from "./money";
import { qrShape } from "./qr";

type QrCard = {
  personName: string;
  paise: number;
  restaurant: string;
  upiId: string;
  isDemo: boolean;
  link: string;
};

function drawCard(card: QrCard): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1000;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the QR image");

  const family = getComputedStyle(document.body).fontFamily;
  const write = (text: string, y: number, font: string, color = "#1c1417") => {
    context.font = `${font} ${family}`;
    context.fillStyle = color;
    context.fillText(text, 360, y, 640);
  };

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 720, 1000);
  context.fillStyle = "#5a0f24";
  context.fillRect(0, 0, 720, 24);
  context.textAlign = "center";
  write(`${card.personName}, your share is`, 104, "500 36px");
  write(formatPaise(card.paise), 184, "700 76px");
  write(card.restaurant, 236, "400 30px", "#6b5c61");

  const { size, path } = qrShape(card.link);
  const scale = Math.floor(600 / size);
  context.save();
  context.translate((720 - size * scale) / 2, 262);
  context.scale(scale, scale);
  context.fillStyle = "#1c1417";
  context.fill(new Path2D(path));
  context.restore();

  write("Scan with any UPI app", 900, "500 32px");
  write(
    card.isDemo ? "Demo QR. Do not pay it." : `Pays ${card.upiId}`,
    948,
    "400 28px",
    "#6b5c61",
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) =>
      blob ? resolve(blob) : reject(new Error("The QR image came out empty")),
    );
  });
}

/** Opens the phone's share sheet, or saves the picture where there is none. */
export async function shareQr(card: QrCard): Promise<"shared" | "saved" | "cancelled"> {
  const blob = await drawCard(card);
  const file = new File(
    [blob],
    `billsplit-${card.personName.toLowerCase().replace(/\W+/g, "-")}.png`,
    {
      type: "image/png",
    },
  );
  const message = {
    files: [file],
    text: `${card.personName}, your share at ${card.restaurant} is ${formatPaise(card.paise)}.`,
  };

  if (navigator.canShare?.(message)) {
    try {
      await navigator.share(message);
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Anything else means sharing is blocked here, so save the picture instead.
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "saved";
}
