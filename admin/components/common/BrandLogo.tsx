
import React from 'react';

interface BrandLogoProps {
  variant?: 'login' | 'header' | 'sidebar';
  className?: string;
}

const BrandLogo: React.FC<BrandLogoProps> = ({ variant = 'login', className = '' }) => {
  const config = {
    login: {
      textSize: "text-[32px] md:text-[40px]",
      gradient: "from-cyan-300 via-blue-500 to-purple-600",
      shadow: "drop-shadow-[0_0_15px_rgba(6,182,212,0.5)]",
      spacing: "tracking-normal"
    },
    header: {
      textSize: "text-xl",
      gradient: "from-cyan-400 to-blue-500",
      shadow: "drop-shadow-[0_0_8px_rgba(6,182,212,0.4)]",
      spacing: "tracking-wide"
    },
    sidebar: {
      textSize: "text-2xl md:text-[28px]",
      gradient: "from-white to-slate-300",
      shadow: "drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]",
      spacing: "tracking-wider"
    }
  };

  const current = config[variant];

  return (
    <div className={`flex select-none items-center justify-center ${className}`} aria-label="일꾼 로고">
      <h1 
        className={`font-['Gugi'] font-bold leading-none text-transparent bg-clip-text bg-gradient-to-r ${current.gradient} ${current.shadow} ${current.textSize} ${current.spacing}`}
        style={{ paddingBottom: '0.1em' }}
      >
        일꾼
      </h1>
    </div>
  );
};

export default BrandLogo;
