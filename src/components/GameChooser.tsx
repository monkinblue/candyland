import React from 'react';
import { Maximize2, Minimize2, Sparkles } from 'lucide-react';
import { CHARACTERS } from '../data/characters';
import { useFullscreen } from '../utils/fullscreen';
import { soundEngine } from '../audio/soundEngine';
import './GameChooser.css';

export interface GameChooserProps {
  onSelectCandyland: () => void;
}

const PREVIEW_TOKENS = CHARACTERS.slice(0, 6);

export const GameChooser: React.FC<GameChooserProps> = ({
  onSelectCandyland,
}) => {
  const { isSupported: canFullscreen, isFullscreen, toggleFullscreen } =
    useFullscreen();

  const handleOpenCandyland = () => {
    void soundEngine.unlock();
    soundEngine.playButtonTap();
    onSelectCandyland();
  };

  return (
    <main className="chooser-page">
      {canFullscreen && (
        <button
          type="button"
          className="chooser-fullscreen-btn"
          onClick={() => {
            soundEngine.playButtonTap();
            toggleFullscreen();
          }}
          aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
          aria-pressed={isFullscreen}
        >
          {isFullscreen ? (
            <Minimize2 size={20} aria-hidden="true" />
          ) : (
            <Maximize2 size={20} aria-hidden="true" />
          )}
          <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
        </button>
      )}

      <div className="chooser-decor" aria-hidden="true">
        <span className="chooser-orb chooser-orb-1" />
        <span className="chooser-orb chooser-orb-2" />
        <span className="chooser-orb chooser-orb-3" />
        <span className="chooser-orb chooser-orb-4" />
      </div>

      <div className="chooser-container">
        <header className="chooser-header">
          <div className="chooser-badge">
            <Sparkles size={18} aria-hidden="true" />
            <span>Welcome to Emma&apos;s Game World</span>
            <Sparkles size={18} aria-hidden="true" />
          </div>

          <h1 className="chooser-title">Choose Your Adventure!</h1>
          <p className="chooser-lead">
            Pick a game below to jump right in — on TV, tablet, or computer.
          </p>
        </header>

        <section
          className="chooser-grid"
          aria-label="Choose a game to play"
        >
          {/* 1. Emma's Rainbow Sketchbook */}
          <a
            href="/rainbow-sketchbook/"
            className="game-choice-card game-choice-card--rainbow"
            onClick={() => {
              void soundEngine.unlock();
              soundEngine.playButtonTap();
            }}
          >
            <div className="game-choice-art-wrap game-choice-art-wrap--rainbow">
              <img
                src="/rainbow-sketchbook/assets/art/title-cover.png"
                alt="Wigglebean smiling beneath Emma's hand-drawn oil-pastel rainbow and spiral sun"
                className="game-choice-art"
                loading="eager"
              />
              <span className="game-choice-pill game-choice-pill--rainbow">
                🎨 Drawn by Emma · Crayon Studio Included
              </span>
            </div>

            <div className="game-choice-body">
              <h2 className="game-choice-title">Emma&apos;s Rainbow Sketchbook</h2>
              <p className="game-choice-desc">
                Explore 6 living wax-crayon worlds with 18-legged Wigglebean,
                restore the smudged rainbow, and paint in Emma&apos;s Art Studio!
              </p>
              <span className="game-choice-cta game-choice-cta--rainbow">
                🌈 Open Rainbow Sketchbook →
              </span>
            </div>
          </a>

          {/* 2. Candyland Family Adventure */}
          <button
            type="button"
            className="game-choice-card game-choice-card--candyland"
            onClick={handleOpenCandyland}
          >
            <div className="game-choice-art-wrap game-choice-art-wrap--candyland">
              <img
                src="/images/board.png"
                alt="Candyland Family Adventure colorful candy board with Cupcake Commons and Candy Castle"
                className="game-choice-art"
                loading="eager"
              />
              <span className="game-choice-pill game-choice-pill--candyland">
                📺 TV + Tablet Family Board Game
              </span>
              <div className="game-choice-tokens" aria-hidden="true">
                {PREVIEW_TOKENS.map((member) => (
                  <img
                    key={member.id}
                    src={`/images/tokens/${member.id}.png`}
                    alt=""
                    className="game-choice-token"
                    loading="eager"
                  />
                ))}
              </div>
            </div>

            <div className="game-choice-body">
              <h2 className="game-choice-title">Candyland Family Adventure</h2>
              <p className="game-choice-desc">
                Host on TV, join from tablets, draw magical candy cards, play
                10-second mini-games, and race to Candy Castle together!
              </p>
              <span className="game-choice-cta game-choice-cta--candyland">
                🍬 Play Candyland →
              </span>
            </div>
          </button>
        </section>
      </div>
    </main>
  );
};

export default GameChooser;
