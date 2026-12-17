import { useEffect, useState } from "react";

/**
 * Geniş ekran (bilgisayar, yatay tablet): menü solda sabit durur, ekranlar geniş düzende açılır.
 * Telefon düzeni bu genişliğin altında olduğu gibi kalır.
 */
const QUERY = "(min-width: 1024px)";

function matches(): boolean {
  try {
    return window.matchMedia(QUERY).matches;
  } catch {
    return false;
  }
}

/** Ekran geniş mi; pencere boyutu değişince güncellenir ve <html>'e "is-desktop" sınıfı verilir */
export function useDesktop(): boolean {
  const [wide, setWide] = useState(matches);
  useEffect(() => {
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia(QUERY);
    } catch {
      return;
    }
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("is-desktop", wide);
  }, [wide]);
  return wide;
}
