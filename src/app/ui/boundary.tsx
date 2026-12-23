"use client";
import { Component, type ReactNode } from "react";

/**
 * Keeps a failure of one page inside the page: the sidebar and the header
 * stay. A change of `at` (the place in the app) clears the failure.
 */
export class Boundary extends Component<
  { at: string; children: ReactNode },
  { failed?: string }
> {
  state: { failed?: string } = {};
  static getDerivedStateFromError() {
    return { failed: "" };
  }
  componentDidCatch(error: unknown) {
    console.error(error);
    this.setState({ failed: this.props.at });
  }
  render() {
    const { failed } = this.state;
    if (failed === undefined || (failed && failed !== this.props.at))
      return this.props.children;
    return (
      <article role="alert">
        <h2>This page did not load</h2>
        <p>
          An error stopped this page. Your library is not changed. Go to a
          different page, or try again.
        </p>
        <button
          className="link mt-4"
          onClick={() => this.setState({ failed: undefined })}
        >
          Try again
        </button>
      </article>
    );
  }
}
