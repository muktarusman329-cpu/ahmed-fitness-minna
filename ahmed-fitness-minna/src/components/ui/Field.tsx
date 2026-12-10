import { Children, cloneElement, Fragment, isValidElement, type ReactNode } from "react";

/** Deterministic ids shared by Field and the control primitives, so wiring cannot be forgotten. */
export function fieldIds(id: string): { hintId: string; errorId: string } {
  return { hintId: `${id}-hint`, errorId: `${id}-error` };
}

export function fieldDescribedBy(
  id: string,
  options: { hint?: ReactNode; error?: ReactNode; describedBy?: string },
): string | undefined {
  const { hintId, errorId } = fieldIds(id);
  const ids = [
    options.hint ? hintId : null,
    options.error ? errorId : null,
    options.describedBy,
  ]
    .filter(Boolean)
    .join(" ")
    .split(/\s+/)
    .filter((value, index, all) => value !== "" && all.indexOf(value) === index);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

type BindableControlProps = {
  id?: string;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-required"?: boolean | "true" | "false";
  required?: boolean;
  /** The control primitives carry their own description props; union them with Field's. */
  hint?: ReactNode;
  error?: ReactNode;
  describedBy?: string;
};

/**
 * The message a wrapped control advertises on its own. Controls point `aria-describedby` at
 * `<id>-error`/`<id>-hint` whenever they receive `error`/`hint`, and only `Field` renders those
 * nodes — so a message handed to the control but not to `Field` would be an assistive-technology
 * reference to nothing and stay invisible. `Field` renders whatever the control declares; its own
 * props win, so one message never becomes two nodes with the same id.
 */
function controlDescriptions(
  node: ReactNode,
  fieldId: string,
): { hint?: ReactNode; error?: ReactNode } {
  const found: { hint?: ReactNode; error?: ReactNode } = {};
  const visit = (child: ReactNode) => {
    if (found.hint !== undefined && found.error !== undefined) return;
    if (Array.isArray(child)) {
      child.forEach(visit);
      return;
    }
    if (!isValidElement(child)) return;
    const props = child.props as BindableControlProps & { children?: ReactNode };
    if (isControl(props, fieldId)) {
      if (found.hint === undefined) found.hint = props.hint;
      if (found.error === undefined) found.error = props.error;
    }
    visit(props.children);
  };
  visit(node);
  return found;
}

function isControl(props: BindableControlProps, fieldId: string): boolean {
  return (
    props.id === fieldId ||
    (typeof props.className === "string" && props.className.split(/\s+/).includes("ui-control"))
  );
}

/**
 * Field owns the `-hint`/`-error` ids, so it binds them onto the control it wraps. A control
 * cannot be forgotten into silence this way, and one that is already wired keeps its ids: the
 * patch is the union of Field's and the control's own descriptions, never a replacement.
 * Only the control (identified by the field id the label already points at, or by `ui-control`)
 * is cloned; wrappers such as `.input-suffix` keep their own wiring. Fragments and arrays are
 * transparent, so a control grouped in either is still reached.
 */
function bindControl(
  child: ReactNode,
  fieldId: string,
  options: { hint?: ReactNode; error?: ReactNode; required?: boolean },
): ReactNode {
  if (!isValidElement(child)) return child;
  if (child.type === Fragment) {
    const inner = (child.props as { children?: ReactNode }).children;
    return <Fragment>{Children.map(inner, (node) => bindControl(node, fieldId, options))}</Fragment>;
  }

  const props = child.props as BindableControlProps;
  if (!isControl(props, fieldId)) return child;

  const hasDescriptions = Boolean(options.hint || options.error);
  const needsRequired = Boolean(
    options.required && props.required === undefined && props["aria-required"] === undefined,
  );
  if (!hasDescriptions && !needsRequired) return child;

  const patch: Record<string, unknown> = {};
  if (hasDescriptions) {
    const own = fieldDescribedBy(fieldId, {
      hint: props.hint,
      error: props.error,
      describedBy: props.describedBy ?? props["aria-describedby"],
    });
    const describedBy = fieldDescribedBy(fieldId, {
      hint: options.hint,
      error: options.error,
      describedBy: own,
    });
    if (describedBy && describedBy !== props["aria-describedby"]) {
      patch["aria-describedby"] = describedBy;
    }
    if ((options.error || props.error) && props["aria-invalid"] === undefined) {
      patch["aria-invalid"] = true;
    }
  }
  if (needsRequired) patch["aria-required"] = true;
  if (Object.keys(patch).length === 0) return child;
  return cloneElement(child, patch);
}

export type FieldProps = {
  /** Id of the control inside this field; the label and descriptions bind to it. */
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  counter?: ReactNode;
  required?: boolean;
  optional?: boolean;
  /** `field--full` or `field--inline` where the layout needs it. */
  className?: string;
  children: ReactNode;
};

export function Field({
  id,
  label,
  hint,
  error,
  counter,
  required = false,
  optional = false,
  className,
  children,
}: FieldProps) {
  const { hintId, errorId } = fieldIds(id);
  const declared = controlDescriptions(children, id);
  const shownHint = hint ?? declared.hint;
  const shownError = error ?? declared.error;

  return (
    <div className={["field", className].filter(Boolean).join(" ")}>
      <label htmlFor={id}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
        {optional ? <span className="field-optional">(optional)</span> : null}
      </label>
      {Children.map(children, (child) =>
        bindControl(child, id, { hint: shownHint, error: shownError, required }),
      )}
      {counter ? <span className="field-counter">{counter}</span> : null}
      {shownHint ? (
        <p className="field-hint" id={hintId}>
          {shownHint}
        </p>
      ) : null}
      {shownError ? (
        <p className="field-error" id={errorId} role="alert">
          {shownError}
        </p>
      ) : null}
    </div>
  );
}
