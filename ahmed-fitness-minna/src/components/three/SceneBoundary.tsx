"use client";

import { Component, type ReactNode } from "react";

type SceneBoundaryProps = {
  onError: () => void;
  children: ReactNode;
};

type SceneBoundaryState = { failed: boolean };

/** Catches WebGL/context creation errors and lets the wrapper show the poster. */
export class SceneBoundary extends Component<SceneBoundaryProps, SceneBoundaryState> {
  state: SceneBoundaryState = { failed: false };

  static getDerivedStateFromError(): SceneBoundaryState {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
