"use client";

/**
 * Two read-only views of a folder's letters: a sealed letter's postmark
 * (Postmark…), and what the next session receives (Next session…), exactly
 * as `a4 letters --latest` prints it. Each reads the folder when it opens,
 * and neither writes anything.
 */

import { timestampMs } from "@bufbuild/protobuf/wkt";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { LetterState, LetterVerdict, type PostmarkView } from "@/lib/desk";
import {
  BROKEN_SEAL_REASON,
  LETTER_STATE_LABEL,
  NEXT_SESSION_WORDS,
  POSTMARK_WORDS,
  postmarkParent,
  sealedAtUtc,
} from "./desk-copy";
import styles from "./SealDialog.module.css";
import type { Readout } from "./workspace/useWorkspace";

/** A file's name from its path. */
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** A modal that shows while `open`, and reads `read()` each time it opens (and when `stamp` changes). */
function useReadModal<T>(open: boolean, read: () => Promise<Readout<T>>, stamp: unknown) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<Readout<T> | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `stamp` changes when the folder's letters do (a seal), so the view reads again.
  useEffect(() => {
    if (!open) return;
    let live = true;
    setResult(null);
    void read().then((r) => {
      if (live) setResult(r);
    });
    return () => {
      live = false;
    };
  }, [open, read, stamp]);

  return { dialog, result };
}

function Frame({
  dialog,
  title,
  wide,
  onClose,
  children,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = wide ? "next-session-title" : "postmark-title";
  return (
    <dialog
      ref={dialog}
      className={`${styles.dialog}${wide ? ` ${styles.wide}` : ""}`}
      aria-labelledby={id}
      onCancel={onClose}
    >
      <h2 id={id}>{title}</h2>
      {children}
      <div className="panel-actions">
        {/* biome-ignore lint/a11y/noAutofocus: the dialog opens on a click, and Close is its only action. */}
        <button type="button" className="btn btn-outline" onClick={onClose} autoFocus>
          Close
        </button>
      </div>
    </dialog>
  );
}

function PostmarkRecord({ view }: { view: PostmarkView }) {
  const { letter, currentDigest, parentPath } = view;
  const postmark = letter.postmark;
  const broken = letter.state === LetterState.BROKEN;
  return (
    <>
      {broken ? (
        <p className={styles.over} role="status">
          {LETTER_STATE_LABEL[LetterState.BROKEN]}: the letter {BROKEN_SEAL_REASON[letter.broken]}. It won’t be
          delivered.
        </p>
      ) : null}
      {postmark ? (
        <dl className={styles.record}>
          <dt>{POSTMARK_WORDS.verdict}</dt>
          <dd>{postmark.verdict === LetterVerdict.ACCEPTED ? "Accepted" : "Returned"}</dd>
          <dt>{POSTMARK_WORDS.signer}</dt>
          <dd>{postmark.signer}</dd>
          {postmark.reason ? (
            <>
              <dt>{POSTMARK_WORDS.reason}</dt>
              <dd>{postmark.reason}</dd>
            </>
          ) : null}
          <dt>{POSTMARK_WORDS.sealed}</dt>
          <dd>{postmark.sealedAt ? sealedAtUtc(timestampMs(postmark.sealedAt)) : ""}</dd>
          <dt>{broken ? POSTMARK_WORDS.digestSealed : POSTMARK_WORDS.digest}</dt>
          <dd className={styles.digest}>{postmark.digest}</dd>
          {broken ? (
            <>
              <dt>{POSTMARK_WORDS.digestNow}</dt>
              <dd className={styles.digest}>{currentDigest ?? POSTMARK_WORDS.letterUnreadable}</dd>
            </>
          ) : null}
          <dt>{POSTMARK_WORDS.parent}</dt>
          <dd>
            {postmarkParent(postmark.parent, parentPath ? nameOf(parentPath) : null)}
            {postmark.parent ? <span className={styles.digest}>{postmark.parent}</span> : null}
          </dd>
        </dl>
      ) : (
        <>
          <p className={styles.meaning}>{POSTMARK_WORDS.unreadable}</p>
          <dl className={styles.record}>
            <dt>{POSTMARK_WORDS.digestNow}</dt>
            <dd className={styles.digest}>{currentDigest ?? POSTMARK_WORDS.letterUnreadable}</dd>
          </dl>
        </>
      )}
    </>
  );
}

function ReadError({ message }: { message: string }) {
  return (
    <p className={styles.error} role="alert">
      {message}
    </p>
  );
}

function PostmarkBody({ result }: { result: Readout<PostmarkView | null> | null }) {
  if (result === null) return null;
  if (result.error !== null) return <ReadError message={result.error} />;
  if (!result.value) return <p className={styles.meaning}>{POSTMARK_WORDS.draft}</p>;
  return <PostmarkRecord view={result.value} />;
}

function DeliveryBody({ result }: { result: Readout<string | null> | null }) {
  if (result === null) return null;
  if (result.error !== null) return <ReadError message={result.error} />;
  if (result.value === null) {
    return (
      <p className={styles.over} role="status">
        {NEXT_SESSION_WORDS.none}
      </p>
    );
  }
  return <pre className={styles.delivery}>{result.value}</pre>;
}

export function PostmarkDialog({
  open,
  letterPath,
  read,
  onClose,
}: {
  open: boolean;
  letterPath: string;
  /** Read the letter's postmark from the folder (the workspace's `postmarkOf`). */
  read: () => Promise<Readout<PostmarkView | null>>;
  onClose: () => void;
}) {
  const { dialog, result } = useReadModal(open, read, letterPath);
  return (
    <Frame dialog={dialog} title={`Postmark of “${nameOf(letterPath)}”`} onClose={onClose}>
      <p className={styles.meaning}>{POSTMARK_WORDS.meaning}</p>
      <PostmarkBody result={result} />
    </Frame>
  );
}

export function NextSessionDialog({
  open,
  read,
  stamp,
  onClose,
}: {
  open: boolean;
  /** Read the delivery from the folder (the workspace's `nextSession`). */
  read: () => Promise<Readout<string | null>>;
  /** Changes when the folder's letters do, so the view reads again. */
  stamp: unknown;
  onClose: () => void;
}) {
  const { dialog, result } = useReadModal(open, read, stamp);
  return (
    <Frame dialog={dialog} title={NEXT_SESSION_WORDS.title} wide onClose={onClose}>
      <p className={styles.meaning}>{NEXT_SESSION_WORDS.meaning}</p>
      <DeliveryBody result={result} />
    </Frame>
  );
}
