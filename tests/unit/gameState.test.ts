import { describe, expect, it } from 'vitest';
import { gameState } from '@/systems/GameState';

describe('gameState restarts', () => {
  it('restartLevel undoes what the abandoned attempt earned, but keeps lost lives', () => {
    gameState.startRun('1-1');
    gameState.addCoin();
    gameState.addScore(100);
    gameState.startLevel('1-2'); // "Next": arrive with the run's coins and score
    expect(gameState.levelScore).toBe(0);

    gameState.addCoin();
    gameState.addScore(250);
    gameState.loseLife();
    expect(gameState.levelScore).toBe(260);

    gameState.restartLevel();
    expect(gameState.coins).toBe(1);
    expect(gameState.score).toBe(110);
    expect(gameState.levelCoins).toBe(0);
    expect(gameState.levelScore).toBe(0);
    expect(gameState.lives).toBe(2);
  });

  it('a fresh run starts from zero', () => {
    gameState.startRun('2-1');
    gameState.addScore(50);
    gameState.restartLevel();
    expect(gameState.score).toBe(0);
    expect(gameState.lives).toBe(3);
  });
});
