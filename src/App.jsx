import { useState } from "react";
import "./index.css";
const API = "https://deckofcardsapi.com/api/deck";

// király, dáma, bubi = 10, az ász = 11, többi = saját értéke
function getCardValue(card) {
  if (["KING", "QUEEN", "JACK"].includes(card.value)) return 10;
  if (card.value === "ACE") return 11;
  return parseInt(card.value === "0" ? "10" : card.value); // "0" jelenti a 10-est az API-ban
}

// kiszamol a kézben lévő lapok összértékét
// ha az ász miatt 21 fölé menne, az ász értéke 11 helyett 1 lesz
function calcScore(cards) {
  let score = 0;
  let aces = 0;

  for (const card of cards) {
    score += getCardValue(card);
    if (card.value === "ACE") aces++;
  }

  // h túlmentünk 21-en és van ász, csökkentsük 10-zel (11 helyett 1-et ér)
  while (score > 21 && aces > 0) {
    score -= 10;
    aces--;
  }

  return score;
}

// egy lapot jelenít meg képként
// ha hidden=true, a lap hátulját mutatja (a dealer rejtett lapja)
function Card({ card, hidden }) {
  const src = hidden
    ? "https://deckofcardsapi.com/static/img/back.png"
    : card.image;

  return (
    <img
      src={src}
      alt={hidden ? "Rejtett lap" : `${card.value} of ${card.suit}`}
      className="card-img"
    />
  );
}

// fo komponens - itt van az egész játék logikája
export default function Blackjack() {
  // useState = olyan változó, aminek változásakor a React újrarajzolja az oldalt

  const [deckId, setDeckId] = useState(null);         // pakli azonosítója az API-ban
  const [playerCards, setPlayerCards] = useState([]); //  játékos lapjai
  const [dealerCards, setDealerCards] = useState([]); //  dealer lapjai
  const [gameOver, setGameOver] = useState(false);    // veget ért-e a kör?
  const [message, setMessage] = useState("");         // eredmeny szöveg 
  const [loading, setLoading] = useState(false);      // tolt-e éppen az API?
  const [balance, setBalance] = useState(1000);       // jatekos egyenlege
  const [bet, setBet] = useState(100);                // aktualis tét
  const [started, setStarted] = useState(false);      // elkezd.-e a game?

  // ezeket mindig kiszámítjuk a jelenlegi lapokból
  const playerScore = calcScore(playerCards);
  const dealerScore = calcScore(dealerCards);

  // uj paklit kér az API-tól és visszaadja az ID-ját
  async function getNewDeck() {
    const res = await fetch(`${API}/new/shuffle/?deck_count=6`);
    const data = await res.json();
    return data.deck_id;
  }

  // adott számú lapot húz a pakliból
  async function drawCards(id, count) {
    const res = await fetch(`${API}/${id}/draw/?count=${count}`);
    const data = await res.json();
    return data.cards;
  }

  // jatek indítása - osztja a lapokat
  async function startGame() {
    if (bet <= 0 || bet > balance) {
      alert("Érvénytelen tét!");
      return;
    }

    setLoading(true);
    setMessage("");
    setGameOver(false);

    // ha még nincs paklink, kérünk egyet az API-tól
    let id = deckId;
    if (!id) {
      id = await getNewDeck();
      setDeckId(id);
    }

    // húzunk 4 lapot egyszerre: játékos, dealer, játékos, dealer
    const cards = await drawCards(id, 4);
    const pCards = [cards[0], cards[2]]; // játékos lapjai
    const dCards = [cards[1], cards[3]]; // dealer lapjai
    setPlayerCards(pCards);
    setDealerCards(dCards);
    setStarted(true);
    setLoading(false);

    // ha rögtön blackjack (21), véget ér a kör
    if (calcScore(pCards) === 21) {
      endGame(pCards, dCards, id);
    }
  }

  // húzok gomb - a játékos húz még egy lapot
  async function hit() {
    setLoading(true);
    const newCards = await drawCards(deckId, 1);
    const updatedHand = [...playerCards, ...newCards];
    setPlayerCards(updatedHand);
    setLoading(false);

    // ha elérte vagy átlépte a 21-et, a kör véget ér
    if (calcScore(updatedHand) >= 21) {
      endGame(updatedHand, dealerCards, deckId);
    }
  }

  // meglalok gomb a dealer húz, majd kiértékeljük
  async function stand() {
    setLoading(true);
    await endGame(playerCards, dealerCards, deckId);
    setLoading(false);
  }
  // kor vége: a dealer húz amíg kell, majd eldől ki nyert
  async function endGame(pCards, dCards, id) {
    // A dealer addig húz, amíg el nem éri a 17-et (ez a szabály)
    let currentDealerCards = [...dCards];
    while (calcScore(currentDealerCards) < 17) {
      const newCards = await drawCards(id, 1);
      currentDealerCards = [...currentDealerCards, ...newCards];
    }
    setDealerCards(currentDealerCards);
    const pScore = calcScore(pCards);
    const dScore = calcScore(currentDealerCards);

    // kiertekeljuk ki nyert
    let msg = "";
    let change = -bet; // alapból veszítjük a tétet

    if (pScore > 21) {
      msg = "💥 Bust! Vesztettél!";
    } else if (dScore > 21) {
      msg = "🎉 Dealer bust! Nyertél!";
      change = bet;
    } else if (pScore === 21 && pCards.length === 2) {
      msg = "🃏 BLACKJACK! Nyertél!";
      change = Math.floor(bet * 1.5); // blackjack esetén 1.5x a nyeremény
    } else if (pScore > dScore) {
      msg = "🏆 Nyertél!";
      change = bet;
    } else if (pScore === dScore) {
      msg = "🤝 Döntetlen!";
      change = 0;
    } else {
      msg = "😞 Vesztettél!";
    }

    setBalance((prev) => prev + change);
    setMessage(msg);
    setGameOver(true);
  }

  // uj kör indítása  alaphelyzetbe állítunk mindent
  function resetGame() {
    setPlayerCards([]);
    setDealerCards([]);
    setMessage("");
    setGameOver(false);
    setStarted(false);

    // ha elfogyott a pénz adunk 1000$-t újra
    if (balance <= 0) {
      setBalance(1000);
      setDeckId(null); // uj paklit is kérünk
    }
  }
  //  megjelenítés (amit a böngésző mutat)
  //  className-ek a Blackjack.css fájlban vannak definiálva
  return (
    <div className="wrapper">
      <div className="container">
        <h1 className="title">🃏 Blackjack</h1>

        {/* egyenleg kijelzés */}
        <p className="balance">💰 Egyenleg: <strong>{balance}$</strong></p>

        {/* dealer lapjai - csak akkor látszik, ha már osztottunk */}
        {started && (
          <div className="section">
            <h2 className="label">
              Dealer {gameOver ? `(${dealerScore})` : ""}
            </h2>
            <div className="cards">
              {dealerCards.map((card, i) => (
                // az első lap látszik, a második rejtett amíg a játékos húz
                <Card key={card.code} card={card} hidden={!gameOver && i === 1} />
              ))}
            </div>
          </div>
        )}

        {/* jatekos lapjai */}
        {started && (
          <div className="section">
            <h2 className="label">Te ({playerScore})</h2>
            <div className="cards">
              {playerCards.map((card) => (
                <Card key={card.code} card={card} />
              ))}
            </div>
          </div>
        )}

        {/* eredmeny üzenet */}
        {message && <div className="message">{message}</div>}

        {/* tet beállítás - csak a kör előtt látszik */}
        {!started && (
          <div className="bet-row">
            <label className="bet-label">Tét: </label>
            <input
              type="number"
              value={bet}
              min={1}
              max={balance}
              onChange={(e) => setBet(Number(e.target.value))}
              className="bet-input"
            />
            <span className="bet-label">$</span>
          </div>
        )}

        {/* gombok */}
        <div className="btn-row">
          {/* osztas gomb csak a kör előtt */}
          {!started && (
            <button className="btn btn-green" onClick={startGame} disabled={loading}>
              {loading ? "Betöltés..." : "🎮 Osztás!"}
            </button>
          )}

          {/* huzok és megallok gombok  csak játék kozben mukszik */}
          {started && !gameOver && (
            <>
              <button className="btn btn-blue" onClick={hit} disabled={loading}>
                👆 Húzok
              </button>
              <button className="btn btn-orange" onClick={stand} disabled={loading}>
                ✋ Megállok
              </button>
            </>
          )}

          {/* uj kör gomb  csak a kör végén */}
          {gameOver && (
            <button className="btn btn-green" onClick={resetGame}>
              🔄 Új kör
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
