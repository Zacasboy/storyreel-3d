import Link from "next/link";
import styles from "./studio.module.css";

/** App name and the switch between its two studios. */
export function Brand({ current }: { current: "stories" | "clips" }) {
  return (
    <header>
      <h1 className={styles.brand}>
        SDF
        <small>S3V7N Digital Frames</small>
      </h1>
      <nav aria-label="Studios" className={styles.studios}>
        <Link href="/" aria-current={current === "stories" ? "page" : undefined}>
          Stories
        </Link>
        <Link href="/clips" aria-current={current === "clips" ? "page" : undefined}>
          Clips
        </Link>
      </nav>
    </header>
  );
}
