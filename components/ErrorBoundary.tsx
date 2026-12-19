"use client";

import { Component, ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw } from "lucide-react";
import { isChunkLoadError, reloadForChunkError } from "@/lib/chunk-recovery";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught error:", error, errorInfo);
    if (isChunkLoadError(error)) {
      reloadForChunkError();
    }
  }

  handleRetry = () => {
    if (this.state.error && isChunkLoadError(this.state.error)) {
      reloadForChunkError({ force: true });
      return;
    }
    // Reset error state to allow component re-render without full page reload
    this.setState({ hasError: false, error: undefined });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <Alert variant="destructive" className="border-destructive/20 bg-destructive/5">
          <div className="mb-3 flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Something went wrong</AlertTitle>
          </div>
          <AlertDescription className="space-y-3">
            <div className="text-sm">
              {this.state.error?.message || "An unexpected error occurred"}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={this.handleRetry}
              className="mt-2 border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              <RefreshCw className="mr-2 h-3 w-3" />
              Try Again
            </Button>
          </AlertDescription>
        </Alert>
      );
    }

    return this.props.children;
  }
}
