/**
 * Reusable equation-solving UI. Pair with the engine in core/algebra.
 *
 *   const solver = useEquationSolver(start);
 *   <EquationView frame={solver.frame} status={solver.viewStatus} selected={solver.selected?.id}
 *                 interactive={!solver.animating && !solver.done} baseFont={48} onPick={solver.pick} />
 *   <MoveOptions eq={solver.current.eq} options={solver.options} selectedItem={solver.selectedItem}
 *                busy={solver.animating} onPlay={solver.play} onCancel={solver.clearSelection} />
 *   <StepHistory history={solver.history} activeIndex={solver.moves} onPick={solver.goTo} />
 *   <SolutionSummary status={solver.status} start={start} />
 *
 * Wrap in <MotionConfig reducedMotion="user"> to respect reduced-motion settings.
 */
export { EquationView, type EquationViewProps } from "./EquationView";
export { FreeMove, MoveOptions, type MoveOptionsProps } from "./MoveOptions";
export { SolutionSummary, type SolutionSummaryProps } from "./SolutionSummary";
export { StepHistory, type StepHistoryProps } from "./StepHistory";
export { useEquationSolver, type EquationSolver, type SolverOptions, type SolverStep } from "./useEquationSolver";
