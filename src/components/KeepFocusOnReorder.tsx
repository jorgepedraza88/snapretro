import { Component, type ReactNode } from 'react';

interface KeepFocusOnReorderProps {
  /** Changes when the children are reordered, e.g. their keys joined. */
  orderKey: string;
  children: ReactNode;
}

/**
 * React reorders keyed children by moving their DOM nodes, and moving a node drops the focus
 * inside it: a participant typing a post would be thrown out of the input whenever the host
 * reorders the columns. This gives the focus back to the element that had it.
 *
 * A class because getSnapshotBeforeUpdate has no hook equivalent: it is the only place that sees
 * the DOM right before React changes it.
 */
export class KeepFocusOnReorder extends Component<KeepFocusOnReorderProps> {
  getSnapshotBeforeUpdate(prevProps: KeepFocusOnReorderProps): HTMLElement | null {
    if (prevProps.orderKey === this.props.orderKey) {
      return null;
    }

    const focused = document.activeElement;
    return focused instanceof HTMLElement && focused !== document.body ? focused : null;
  }

  componentDidUpdate(
    _prevProps: KeepFocusOnReorderProps,
    _prevState: unknown,
    focused: HTMLElement | null
  ) {
    const current = document.activeElement;

    // Only when the move dropped the focus: never take it from wherever it is now.
    if (focused?.isConnected && (current === null || current === document.body)) {
      focused.focus({ preventScroll: true });
    }
  }

  render() {
    return this.props.children;
  }
}
