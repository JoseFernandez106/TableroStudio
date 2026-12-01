import React, { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#2A2824] hover:bg-[#34312C] border border-white/10 text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5 text-[#95C662]" />
        <span>Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#2A2824] hover:bg-[#34312C] border border-white/10 text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#95C662]" />
          <span>Instalar en iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-xl bg-[#211F1C] border border-white/12 p-5 shadow-2xl space-y-3">
              <h3 className="font-display font-bold text-base text-[#F3F1EC]">
                Instalar en iPhone / iPad
              </h3>
              <p className="text-xs text-[#B4B0A8] leading-relaxed">
                1. Pulsa el botón <strong>Compartir</strong> en la barra de Safari.
                <br />
                2. Desliza hacia abajo y selecciona <strong>Añadir a pantalla de inicio</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[40px] rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-18 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#2A2824] border border-[#D9A441]/45 px-3 py-2 text-xs font-medium text-[#F3F1EC] shadow-lg">
      <WifiOff className="w-3.5 h-3.5 text-[#D9A441] shrink-0" />
      <span>Modo sin conexión · Stockfish 19 sigue operativo</span>
    </div>
  );
};
