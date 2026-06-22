"use client";

import { useState } from "react";
import type { HttpMethod, TestConfig } from "@/types/loadtest";

interface Props {
  onSubmit: (config: TestConfig) => void;
  disabled: boolean;
}

// Mirrors the bounds enforced server-side in backend/app/models.py —
// validating here too gives instant feedback instead of a round trip.
const BOUNDS = {
  concurrency: { min: 1, max: 500 },
  duration: { min: 1, max: 120 },
  rampUp: { min: 0, max: 60 },
};

export function TestConfigForm({ onSubmit, disabled }: Props) {
  const [targetUrl, setTargetUrl] = useState("https://httpbin.org/get");
  const [method, setMethod] = useState<HttpMethod>("GET");
  const [concurrency, setConcurrency] = useState(20);
  const [duration, setDuration] = useState(10);
  const [rampUp, setRampUp] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function validate(): string | null {
    try {
      const parsed = new URL(targetUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return "URL must start with http:// or https://";
      }
    } catch {
      return "Enter a valid URL, e.g. https://httpbin.org/get";
    }
    if (concurrency < BOUNDS.concurrency.min || concurrency > BOUNDS.concurrency.max) {
      return `Concurrency must be between ${BOUNDS.concurrency.min} and ${BOUNDS.concurrency.max}`;
    }
    if (duration < BOUNDS.duration.min || duration > BOUNDS.duration.max) {
      return `Duration must be between ${BOUNDS.duration.min} and ${BOUNDS.duration.max} seconds`;
    }
    if (rampUp < BOUNDS.rampUp.min || rampUp > BOUNDS.rampUp.max) {
      return `Ramp-up must be between ${BOUNDS.rampUp.min} and ${BOUNDS.rampUp.max} seconds`;
    }
    if (rampUp > duration) {
      return "Ramp-up can't be longer than the test duration";
    }
    return null;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    onSubmit({
      target_url: targetUrl,
      method,
      concurrency,
      duration_seconds: duration,
      ramp_up_seconds: rampUp,
      request_timeout_seconds: 10,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="config-form">
      <div className="field">
        <label htmlFor="target_url">target url</label>
        <input
          id="target_url"
          type="text"
          value={targetUrl}
          onChange={(e) => setTargetUrl(e.target.value)}
          placeholder="https://httpbin.org/get"
          disabled={disabled}
          spellCheck={false}
        />
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="method">method</label>
          <select
            id="method"
            value={method}
            onChange={(e) => setMethod(e.target.value as HttpMethod)}
            disabled={disabled}
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="concurrency">
            concurrency <span className="hint">({BOUNDS.concurrency.min}–{BOUNDS.concurrency.max})</span>
          </label>
          <input
            id="concurrency"
            type="number"
            value={concurrency}
            onChange={(e) => setConcurrency(Number(e.target.value))}
            min={BOUNDS.concurrency.min}
            max={BOUNDS.concurrency.max}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="duration">
            duration (s) <span className="hint">({BOUNDS.duration.min}–{BOUNDS.duration.max})</span>
          </label>
          <input
            id="duration"
            type="number"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            min={BOUNDS.duration.min}
            max={BOUNDS.duration.max}
            disabled={disabled}
          />
        </div>

        <div className="field">
          <label htmlFor="ramp_up">
            ramp-up (s) <span className="hint">(0–{BOUNDS.rampUp.max})</span>
          </label>
          <input
            id="ramp_up"
            type="number"
            value={rampUp}
            onChange={(e) => setRampUp(Number(e.target.value))}
            min={BOUNDS.rampUp.min}
            max={BOUNDS.rampUp.max}
            disabled={disabled}
          />
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}

      <button type="submit" disabled={disabled} className="primary-button">
        {disabled ? "test running…" : "start load test"}
      </button>
    </form>
  );
}
