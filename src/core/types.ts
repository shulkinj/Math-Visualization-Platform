import type { ComponentType, ReactNode } from "react";
import type { PaletteColor } from "../theme/colors";
import type { PracticeProps } from "./practice/types";
import type { TopicPlace } from "./topics";

// ---------- Parameter schema ----------

interface BaseParam {
  /** Plain-text label for the control. */
  label: string;
  /** Optional TeX label, shown instead of `label` (e.g. "a_{11}"). */
  tex?: string;
  /** Optional help text shown under the control. */
  hint?: string;
  /** Leave this out of the controls on student links. Its value still travels with the link. */
  teacherOnly?: boolean;
}

export interface NumberParam extends BaseParam {
  type: "number";
  default: number;
  min: number;
  max: number;
  step?: number;
}

export interface BooleanParam extends BaseParam {
  type: "boolean";
  default: boolean;
}

export interface SelectParam<O extends string = string> extends BaseParam {
  type: "select";
  default: O;
  options: readonly O[];
  /** Optional display labels, keyed by option. */
  optionLabels?: Partial<Record<O, string>>;
}

export interface ColorParam extends BaseParam {
  type: "color";
  default: PaletteColor;
}

export interface PointParam extends BaseParam {
  type: "point";
  default: readonly [number, number];
}

/** A math expression typed by the teacher, e.g. "sin(x)/x". Parse it with core/expression. */
export interface ExpressionParam extends BaseParam {
  type: "expression";
  default: string;
  /** Variables the expression may use. Defaults to ["x"]. */
  variables?: readonly string[];
}

export interface TextParam extends BaseParam {
  type: "text";
  default: string;
}

export type ParamDef = NumberParam | BooleanParam | SelectParam | ColorParam | PointParam | ExpressionParam | TextParam;

export type ParamSchema = Record<string, ParamDef>;

export type Point2 = [number, number];

export type ParamValue<D> = D extends NumberParam
  ? number
  : D extends BooleanParam
    ? boolean
    : D extends SelectParam<infer O>
      ? O
      : D extends ColorParam
        ? PaletteColor
        : D extends PointParam
          ? Point2
          : string;

export type ParamValues<S extends ParamSchema> = { [K in keyof S]: ParamValue<S[K]> };

// ---------- Visualization module ----------

/** `topic` and `subtopic` say where it goes on the home page. core/topics.ts lists them. */
export type VisualizationMeta = TopicPlace & {
  /** Must equal the folder name. Used in URLs, so never rename it after sharing. */
  id: string;
  title: string;
  description: string;
  /** Words to find it by in the home page's search, beyond its title and description. */
  tags?: string[];
  renderer: "2d" | "3d";
  /** Changing the options is how you use this activity, so new student links show them unless the teacher says not to. */
  optionsForStudents?: boolean;
  /**
   * Only if it has a practice.ts, which puts it on the Practice page and lets a teacher assign it. How many levels it
   * has, and how many ways to work on them if more than one, for its card. A test checks that these are right.
   */
  practice?: { levels: number; ways?: number };
};

// ---------- Home page thumbnail ----------

export interface ThumbnailDef {
  /** How long it plays, at most 5. */
  seconds: number;
  /**
   * What to draw at `t`, which goes from 0 to 1, inside an SVG 160 wide and 90 high.
   * It rests on `t = 1`, so that has to be a good picture by itself. Don't use hooks or element ids.
   */
  draw: (t: number) => ReactNode;
}

export type ViewMode = "teacher" | "student";

export interface VisualizationProps<S extends ParamSchema> {
  params: ParamValues<S>;
  setParam: <K extends keyof S>(key: K, value: ParamValues<S>[K]) => void;
  /** True when a student link has locked this param. */
  isLocked: (key: keyof S) => boolean;
  mode: ViewMode;
  /** Set only while showing a problem from a practice set (a guest's or homework). Without it, nothing about the activity changes. */
  practice?: PracticeProps;
}

export interface VisualizationModule<S extends ParamSchema = ParamSchema> {
  meta: VisualizationMeta;
  params: S;
  Component: ComponentType<VisualizationProps<S>>;
}

// The registry stores modules with different schemas side by side.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyVisualization = VisualizationModule<any>;
