import { useEffect, useState } from "react";
import { TAX_YEAR } from "../core/constants";

/** Time left until midnight on 31 December, in the visitor's own time zone. */
export function secondsLeft(now = new Date()): number {
  const end = new Date(TAX_YEAR + 1, 0, 1, 0, 0, 0);
  return Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
}

export function Countdown() {
  const [s, setS] = useState(secondsLeft());
  useEffect(() => {
    const t = setInterval(() => setS(secondsLeft()), 1000);
    return () => clearInterval(t);
  }, []);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="clock" role="timer" aria-label={`${d} days ${h} hours left in the ${TAX_YEAR} tax year`}>
      <div className="label">Left to sell for {TAX_YEAR}</div>
      {s > 0 ? (
        <div className="digits">
          <div><b>{d}</b><span>days</span></div>
          <div><b>{p(h)}</b><span>hours</span></div>
          <div><b>{p(m)}</b><span>min</span></div>
          <div><b>{p(sec)}</b><span>sec</span></div>
        </div>
      ) : (
        <div className="digits"><div><b>Closed</b></div></div>
      )}
      <p>
        A sale counts for {TAX_YEAR} if it happens by 31 December. Leave a few days spare: networks get busy.
      </p>
    </div>
  );
}
