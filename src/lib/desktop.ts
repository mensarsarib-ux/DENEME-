import { useEffect, useState } from "react";

/**
 * Geniş ekran (bilgisayar, yatay tablet): ekranlar geniş düzende açılır.
 * Telefon düzeni bu genişliğin altında olduğu gibi kalır.
 */
const WIDE = "(min-width: 1024px)";
/**
 * Yan çevrilmiş telefon: geniş ama alçak ekran. Yalnızca ana ekranda geniş düzen açılır (liste solda, raporlar
 * sağda). Diğer sayfalar telefon düzeninde kalır: tutar tuş takımı gibi dokunmatik parçalar orada gereklidir.
 */
const LANDSCAPE_PHONE = "(orientation: landscape) and (min-width: 600px) and (max-height: 560px)";

function useQuery(query: string): boolean {
  const read = () => {
    try {
      return window.matchMedia(query).matches;
    } catch {
      return false;
    }
  };
  const [on, setOn] = useState(read);
  useEffect(() => {
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia(query);
    } catch {
      return;
    }
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, [query]);
  return on;
}

/**
 * Geniş düzen açık mı; pencere boyutu ya da telefonun yönü değişince güncellenir ve <html>'e "is-desktop"
 * (yan çevrilmiş telefonda ayrıca "is-landscape-phone") sınıfı verilir. onHome: ana ekran mı gösteriliyor.
 */
export function useDesktop(onHome = true): boolean {
  const wide = useQuery(WIDE);
  const sideways = useQuery(LANDSCAPE_PHONE) && !wide && onHome;
  const on = wide || sideways;
  useEffect(() => {
    document.documentElement.classList.toggle("is-desktop", on);
    document.documentElement.classList.toggle("is-landscape-phone", sideways);
  }, [on, sideways]);
  return on;
}
