import { useMemo } from "react";
import { describeScene, type Scene } from "../../core/engine3d";

/**
 * Words for a scene, for people who can't see it. Give your own `describe` to say what matters in your game, then pass
 * the result as a viewport's `description`.
 */
export const useStageDescription = (scene: Scene, describe: (scene: Scene) => string = describeScene): string =>
  useMemo(() => describe(scene), [scene, describe]);
