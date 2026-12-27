import { create } from "qrcode";
import { useMemo } from "react";

export const QrCode = ({ text, size }: { text: string; size: number }) => {
  const { count, path } = useMemo(() => {
    const { modules } = create(text, { errorCorrectionLevel: "M" });
    let d = "";
    for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { count: modules.size, path: d };
  }, [text]);
  return (
    <svg width={size} height={size} viewBox={`-2 -2 ${count + 4} ${count + 4}`} shapeRendering="crispEdges" role="img" aria-label="参加用QRコード">
      <path d={`M-2-2h${count + 4}v${count + 4}h-${count + 4}z`} fill="#fff" /><path d={path} fill="#000" />
    </svg>
  );
};
