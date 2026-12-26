// 用手指玩的裝置。網址加 ?touch 可以在電腦上看手機的樣子
export const usesFingers = () => new URLSearchParams(location.search).has('touch') || globalThis.matchMedia?.('(pointer: coarse)').matches === true;
