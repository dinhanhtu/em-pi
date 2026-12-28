package us.ninosh.empi;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** When a routine's agent has run out of quota, the other agents the routine offers are the way on (web routineAgents.ts). */
final class RoutineAgents {
    private static final Pattern QUOTA = Pattern.compile("\\bquota\\b|rate.?limit|usage limit|limit (?:reached|exceeded)|exceeded (?:your |the )?(?:limit|plan|quota)"
        + "|upgrade your (?:plan|subscription)|too many requests|\\b429\\b|credit balance|out of credits", Pattern.CASE_INSENSITIVE);

    static final class Alt {
        final String current;
        final List<String> others;

        Alt(String current, List<String> others) {
            this.current = current;
            this.others = others;
        }
    }

    private RoutineAgents() {}

    /** An error that says the agent's quota, plan or rate limit is the reason, not the routine. */
    static boolean quotaHit(String error) {
        return error != null && QUOTA.matcher(error).find();
    }

    /** The routine's own choice of agent and the other agents it offers, or null when it offers none. */
    static Alt other(List<RoutineOptions.Option> options) {
        for (RoutineOptions.Option o : options) {
            if (!o.key.equals("agent")) continue;
            List<String> others = new ArrayList<>();
            for (String c : o.choices) if (!c.equals(o.value)) others.add(c);
            return others.isEmpty() ? null : new Alt(o.value, others);
        }
        return null;
    }
}
