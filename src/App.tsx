import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";
import { answerYesNo, checkGuess, generateSecret, SecretPayload, YesNo } from "./lib/gemini";

type Msg =
  | { role: "system"; text: string }
  | { role: "user"; kind: "question"; text: string; n: number }
  | { role: "ai"; kind: "answer"; answer: YesNo; n: number }
  | { role: "user"; kind: "guess"; text: string; n: number }
  | { role: "system"; kind: "result"; text: string };

const MAX_TURNS = 20;

export default function App() {
  const [loading, setLoading] = useState(false);
  const [secret, setSecret] = useState<SecretPayload | null>(null);
  const [turn, setTurn] = useState(0);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [qInput, setQInput] = useState("");
  const [gInput, setGInput] = useState("");
  const [status, setStatus] = useState<"idle" | "playing" | "won" | "lost">("idle");
  const listRef = useRef<HTMLDivElement>(null);

  const remaining = useMemo(() => Math.max(0, MAX_TURNS - turn), [turn]);

  useEffect(() => {
    // 첫 렌더에서 자동 새 게임
    newGame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // 스크롤 하단 고정
    listRef.current?.scrollTo({ top: 999999, behavior: "smooth" });
  }, [messages]);

  async function newGame() {
    setLoading(true);
    setStatus("idle");
    setTurn(0);
    setMessages([]);
    try {
      const s = await generateSecret();
      setSecret(s);
      setMessages([
        { role: "system", text: "새 게임 시작! 예/아니오로 대답할 수 있는 질문을 해보세요." },
        { role: "system", text: `분류 힌트: ${s.category}` }
      ]);
      setStatus("playing");
    } catch (e: any) {
      setMessages([{ role: "system", text: `시크릿 생성 실패: ${e?.message || e}` }]);
      setStatus("idle");
    } finally {
      setLoading(false);
      setQInput("");
      setGInput("");
    }
  }

  async function submitQuestion() {
    if (!secret || status !== "playing" || !qInput.trim()) return;
    if (turn >= MAX_TURNS) return;

    const n = turn + 1;
    const q = qInput.trim();
    setQInput("");
    setMessages((m) => [...m, { role: "user", kind: "question", text: q, n }]);
    setTurn(n);

    try {
      const a = await answerYesNo(secret.secret, q);
      setMessages((m) => [...m, { role: "ai", kind: "answer", answer: a, n }]);
      if (n >= MAX_TURNS) {
        setStatus("lost");
        setMessages((m) => [...m, { role: "system", kind: "result", text: `패배! 정답은 “${secret.secret}”` }]);
      }
    } catch (e: any) {
      setMessages((m) => [...m, { role: "system", text: `오류: ${e?.message || e}` }]);
    }
  }

  async function submitGuess() {
    if (!secret || status !== "playing" || !gInput.trim()) return;

    const n = turn + 1;
    const g = gInput.trim();
    setGInput("");
    setMessages((m) => [...m, { role: "user", kind: "guess", text: g, n }]);
    setTurn(n);

    try {
      const ok = await checkGuess(secret.secret, g);
      if (ok) {
        setStatus("won");
        setMessages((m) => [...m, { role: "system", kind: "result", text: `정답! “${secret.secret}” 🎉` }]);
      } else {
        setMessages((m) => [...m, { role: "ai", kind: "answer", answer: "아니오", n }]);
        if (n >= MAX_TURNS) {
          setStatus("lost");
          setMessages((m) => [...m, { role: "system", kind: "result", text: `패배! 정답은 “${secret.secret}”` }]);
        }
      }
    } catch (e: any) {
      setMessages((m) => [...m, { role: "system", text: `오류: ${e?.message || e}` }]);
    }
  }

  const canPlay = status === "playing" && !loading;

  return (
    <div className="wrap">
      <header className="top">
        <h1>스무고개 🎯</h1>
        <div className="stats">
          <span>남은 횟수: <strong>{remaining}</strong> / {MAX_TURNS}</span>
          {secret && <button className="hint" onClick={() => alert(`힌트: ${secret.hint || "힌트 없음"}`)}>힌트 보기</button>}
          <button onClick={newGame} disabled={loading}>새 게임</button>
        </div>
      </header>

      <main className="main">
        <section className="board" ref={listRef}>
          {messages.map((m, i) => {
            if (m.role === "system" && (m as any).kind === "result") {
              return <div key={i} className="msg result">{m.text}</div>;
            }
            if (m.role === "system") return <div key={i} className="msg sys">{m.text}</div>;
            if (m.role === "user" && m.kind === "question") {
              return <div key={i} className="msg user">Q{m.n}. {m.text}</div>;
            }
            if (m.role === "user" && m.kind === "guess") {
              return <div key={i} className="msg user guess">추측{m.n}. {m.text}</div>;
            }
            if (m.role === "ai" && m.kind === "answer") {
              return <div key={i} className={`msg ai ${m.answer}`}>{m.answer}</div>;
            }
            return null;
          })}
        </section>

        <section className="controls">
          <div className="box">
            <label>질문 (예/아니오로 답할 수 있게 작성)</label>
            <div className="row">
              <input
                placeholder="예: 동물인가요?"
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submitQuestion()}
                disabled={!canPlay}
              />
              <button onClick={submitQuestion} disabled={!canPlay || !qInput.trim()}>질문하기</button>
            </div>
          </div>

          <div className="box">
            <label>정답 추측</label>
            <div className="row">
              <input
                placeholder="예: 고양이"
                value={gInput}
                onChange={(e) => setGInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submitGuess()}
                disabled={!canPlay}
              />
              <button onClick={submitGuess} disabled={!canPlay || !gInput.trim()}>정답제출</button>
            </div>
          </div>

          {status === "lost" && <p className="lose">아쉽지만 패배! 새 게임을 눌러 다시 시작해보세요.</p>}
          {status === "won"  && <p className="win">축하합니다! 정답을 맞추셨습니다 🎉</p>}
        </section>
      </main>

      <footer className="foot">
        <small>
          Powered by Gemini via Cloud Run proxy · 모든 입력(질문/추측)은 1회로 카운트됩니다.
        </small>
      </footer>
    </div>
  );
}
