# Prompt grading rubric

Score each line from 1 (bad) to 5 (great), with a one-line reason that quotes the output.

| Line | What a 5 looks like |
|---|---|
| Specific | Names real titles from the library, and every claim is tied to particular books. |
| Grounded | No made-up books presented as part of the library. Numbers match the LIBRARY FACTS block. |
| Not generic | No line that would fit any reader ("you love a good story"). Nothing repeated across sections. |
| Tone | The roast is funny and sharp but not cruel. The profile keeps every guess, including politics and family status. |
| Recommendations | Nothing already read or shelved, no later books in a series already started, a real spread of picks. |
| Format | No markdown or asterisks, every field filled, it says "you", not "the reader". |

Run with `npm run eval -- --feature <quick|deep|recommend|year|all> --library <demo|fixture|mine|all>`.
Results land in `evals/runs/`, which is not committed.
