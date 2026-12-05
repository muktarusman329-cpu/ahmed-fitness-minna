"use client";

import {
  TrainingPlanCard,
  TrainingProgressCard,
  TrainingSessionCard,
} from "@/components/training/TrainingCards";
import {
  TrainingEmptyState,
  TrainingErrorState,
  TrainingLoading,
  TrainingSectionHeader,
} from "@/components/training/TrainingStates";
import {
  type TrainingAppointmentView,
  type TrainingPlanView,
  type TrainingProgressView,
} from "@/lib/training";
import { useTrainingList } from "@/lib/training-client";

export function MemberTrainingPanel() {
  const plans = useTrainingList<TrainingPlanView>("/api/member/training/plans");
  const sessions = useTrainingList<TrainingAppointmentView>("/api/member/training/appointments");
  const progress = useTrainingList<TrainingProgressView>("/api/member/training/progress");

  const now = Date.now();
  const activePlans = plans.items.filter((plan) => plan.status === "active");
  const archivedPlans = plans.items.filter((plan) => plan.status === "archived");
  const upcomingSessions = sessions.items
    .filter(
      (session) =>
        session.status === "scheduled" && new Date(session.startsAt).getTime() >= now,
    )
    .sort((left, right) => left.startsAt.localeCompare(right.startsAt));
  const recentSessions = sessions.items
    .filter((session) => !upcomingSessions.some((upcoming) => upcoming.id === session.id))
    .sort((left, right) => right.startsAt.localeCompare(left.startsAt))
    .slice(0, 5);
  const latestProgress = progress.items.slice(0, 6);

  return (
    <div className="training-page">
      <section className="training-hero" aria-labelledby="member-training-hero-title">
        <div className="training-hero__copy">
          <p className="training-kicker">YOUR TRAINING</p>
          <h2 id="member-training-hero-title">Your programme, in one place.</h2>
          <p>
            Review the plan your coach built, keep up with scheduled sessions, and see the
            progress behind every check-in.
          </p>
          <ul className="training-hero__points" aria-label="What you can see here">
            <li>Workout plans</li>
            <li>Scheduled sessions</li>
            <li>Progress check-ins</li>
          </ul>
        </div>
        <span className="training-hero__mark" aria-hidden="true">
          <svg viewBox="0 0 240 240" fill="none">
            <circle cx="120" cy="120" r="88" stroke="currentColor" strokeOpacity=".18" />
            <circle cx="120" cy="120" r="62" stroke="currentColor" strokeOpacity=".12" />
            <path d="M64 120h112" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
            <rect x="48" y="96" width="16" height="48" rx="6" fill="currentColor" />
            <rect x="176" y="96" width="16" height="48" rx="6" fill="currentColor" />
            <rect x="68" y="106" width="10" height="28" rx="4" fill="currentColor" opacity=".7" />
            <rect x="162" y="106" width="10" height="28" rx="4" fill="currentColor" opacity=".7" />
          </svg>
        </span>
      </section>

      <div className="training-member-grid">
        <section className="training-section training-member-section">
          <TrainingSectionHeader
            eyebrow="PROGRAMME"
            title="Workout plans"
            description="The active plan your coach wants you to follow."
            action={
              <button
                type="button"
                className="training-btn training-btn--quiet training-btn--compact"
                onClick={() => plans.reload()}
                disabled={plans.loading}
              >
                Refresh
              </button>
            }
          />
          {plans.loading ? (
            <TrainingLoading label="Loading your workout plans" count={2} />
          ) : plans.error ? (
            <TrainingErrorState message={plans.error} onRetry={plans.reload} />
          ) : activePlans.length ? (
            <div className="training-plan-grid training-plan-grid--member">
              {activePlans.map((plan) => (
                <TrainingPlanCard key={plan.id} plan={plan} perspective="member" />
              ))}
            </div>
          ) : (
            <TrainingEmptyState
              icon="plan"
              title="No active plan right now"
              description="When your coach publishes a plan, it will appear here with every exercise and target."
            />
          )}
          {archivedPlans.length ? (
            <details className="training-archived">
              <summary>
                View archived plans
                <span>{archivedPlans.length}</span>
              </summary>
              <div className="training-plan-grid training-plan-grid--member">
                {archivedPlans.map((plan) => (
                  <TrainingPlanCard key={plan.id} plan={plan} perspective="member" />
                ))}
              </div>
            </details>
          ) : null}
        </section>

        <section className="training-section training-member-section">
          <TrainingSectionHeader
            eyebrow="CALENDAR"
            title="Your sessions"
            description="Upcoming one-to-one sessions with your coach."
            action={
              <button
                type="button"
                className="training-btn training-btn--quiet training-btn--compact"
                onClick={() => sessions.reload()}
                disabled={sessions.loading}
              >
                Refresh
              </button>
            }
          />
          {sessions.loading ? (
            <TrainingLoading label="Loading your training sessions" count={2} />
          ) : sessions.error ? (
            <TrainingErrorState message={sessions.error} onRetry={sessions.reload} />
          ) : sessions.items.length === 0 ? (
            <TrainingEmptyState
              icon="calendar"
              title="No sessions scheduled"
              description="Your coach will schedule your next session here."
            />
          ) : (
            <>
              {upcomingSessions.length ? (
                <div className="training-session-list">
                  {upcomingSessions.map((session) => (
                    <TrainingSessionCard
                      key={session.id}
                      session={session}
                      perspective="member"
                    />
                  ))}
                </div>
              ) : (
                <p className="training-schedule-group__empty">No upcoming sessions right now.</p>
              )}
              {recentSessions.length ? (
                <div className="training-schedule-group training-schedule-group--recent">
                  <h3>Recent sessions</h3>
                  <div className="training-session-list">
                    {recentSessions.map((session) => (
                      <TrainingSessionCard
                        key={session.id}
                        session={session}
                        perspective="member"
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>

        <section className="training-section training-member-section">
          <TrainingSectionHeader
            eyebrow="MEASURED PROGRESS"
            title="Progress check-ins"
            description="Measurements your coach recorded during your check-ins."
            action={
              <button
                type="button"
                className="training-btn training-btn--quiet training-btn--compact"
                onClick={() => progress.reload()}
                disabled={progress.loading}
              >
                Refresh
              </button>
            }
          />
          {progress.loading ? (
            <TrainingLoading label="Loading your progress records" count={2} />
          ) : progress.error ? (
            <TrainingErrorState message={progress.error} onRetry={progress.reload} />
          ) : latestProgress.length ? (
            <div className="training-progress-grid training-progress-grid--member">
              {latestProgress.map((record) => (
                <TrainingProgressCard key={record.id} record={record} perspective="member" />
              ))}
            </div>
          ) : (
            <TrainingEmptyState
              icon="progress"
              title="No check-ins yet"
              description="After your next progress check-in, your measurements will appear here."
            />
          )}
        </section>
      </div>
    </div>
  );
}
