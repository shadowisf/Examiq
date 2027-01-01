# 👁️ Examiq

An online exam platform with built-in proctoring, for schools.

Teachers set up courses and exams. Students take them in the browser while Examiq watches for signs of cheating: it tracks where they look through the webcam, counts their key presses and mouse clicks, and blocks the screen when they switch away. Objective questions are marked automatically, and written or coding answers are marked by an AI model. Teachers then see each student's score next to what was recorded during the exam.

An admin creates the student and teacher accounts. There is no public sign-up.

<img width="1680" alt="Examiq dashboard" src="https://github.com/user-attachments/assets/8153fe47-c4f5-46b3-9c8c-e112f026b4ac" />

<br>

## How it works

The home page asks who you are (teacher, student or admin) and opens the sign-in form for that role. You can only sign in with an account of the role you picked. The sign-in screen also lists a demo account for each role.

### For admins

- Create student and teacher accounts (name, email, password, role). Accounts are confirmed straight away, with no email check.
- Edit an account's name, email or role, or delete it. Deleting a student also removes them from every course they were in.
- Admin accounts and the three demo accounts can't be changed from the app.

### For teachers

| Section     | What it's for                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Courses** | Create, edit and delete courses (name, description, enrolled students). A course page lists its exams and students.                   |
| **Exams**   | Create, edit and delete exams for a course: a name, a deadline, and any number of questions. Preview an exam the way students see it. |
| **Results** | See every result for your exams. Open one to see each answer, mark answers correct or incorrect by hand, or delete the result.        |

Question types:

| Type              | How it's marked                                                    |
| ----------------- | ------------------------------------------------------------------ |
| Multiple choice   | Compared with the option the teacher picked (3 options)            |
| True or false     | Compared with the teacher's answer                                 |
| Fill in the blank | Compared with the teacher's answer, ignoring case and outer spaces |
| Paragraph         | Marked by an AI model                                              |
| Coding challenge  | Marked by an AI model                                              |

For fill in the blank, the teacher writes the full sentence and the answer. Students see the sentence with the answer replaced by `_____`.

### For students

1. The dashboard lists your courses and their exams, newest deadline first. An exam you've finished links to your result instead.
2. Open an exam and **calibrate** the eye tracker (camera access is needed, in good light and full screen). Then press **Start Exam**.
3. A timer counts down to the deadline. When it runs out, your answers are submitted automatically.
4. While the exam is open:
   - switching to another window or tab covers the page with a "you have been blocked" screen until you come back
   - right-click is disabled
5. After you submit, the exam links to your result page with your score. Each exam can be submitted once. Exams past their deadline can't be started or submitted. A teacher can delete a result to let the student try again.

### What's recorded during an exam

| Record       | How                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| **Gazes**    | The webcam eye tracker counts each time your gaze lands within 1.5% of a screen edge or corner (8 areas). |
| **Keyboard** | A count of every key pressed.                                                                             |
| **Mouse**    | A count of left, middle and right clicks.                                                                 |
| **Blurs**    | How many times the window lost focus and got it back.                                                     |

Only teachers see these numbers, on the result page.

### AI marking

When a student submits, each paragraph or coding answer is sent to an AI model on [OpenRouter](https://openrouter.ai) (`openrouter/free` unless `OPEN_ROUTER_MODEL` says otherwise), which is asked to reply "yes" or "no". If the answer is wrong, the model is asked for a short correct answer, which is shown on the result page. Teachers can override any mark by hand. If the AI can't be reached, the exam is still saved and the answer is left for the teacher to mark.

<br>

## Tech stack

| Part        | What                                                                |
| ----------- | ------------------------------------------------------------------- |
| Framework   | Next.js 15 (App Router, Server Actions), React 19, TypeScript       |
| Styling     | Sass                                                                |
| Auth and DB | Supabase (Auth and Postgres) through `@supabase/ssr`                |
| AI marking  | OpenRouter through the `openai` SDK                                 |
| Proctoring  | `react-eye-tracking` (WebGazer webcam eye tracking), browser events |

```
src/app/
├─ page.tsx              # role picker
├─ signin/ · signout/
├─ dashboard/            # one page for all roles, plus all create/edit/delete actions
├─ course/[id]/          # course details, exams and students
├─ exam/[id]/            # take an exam (students) or preview and edit it (teachers)
│  └─ components/        # ExamForm, timer, eye, input and window trackers
├─ result/[id]/          # answers, score and proctoring records
├─ components/           # nav bar, messages, loading and blocked screens
└─ utils/
   ├─ supabase/          # browser and server Supabase clients
   └─ default/           # data loading, role checks, IDs, date formatting
```

### Data model

Each Supabase user has a `role` in `app_metadata`, which only the server can change, and a `display_name` in `user_metadata`. Everything else is in three tables:

| Table    | Columns used by the app                                                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `course` | `id` (`C-XXXXXXXX`), `name`, `description`, `author` (teacher's user ID), `students` (`{ "id": [user IDs] }`), `created_at`                         |
| `exam`   | `id` (`E-XXXXXXXX`), `course_id`, `name`, `deadline` (UTC), `author`, `items` (questions as JSON)                                                   |
| `result` | `id` (`R-XXXXXXXX`), `student_id`, `exam_id`, `contents` (each answer, the correct answer and its status), `gazes`, `inputs`, `blurs`, `created_at` |

The tables live in the Supabase project. The row-level security policies are in [`supabase/policies.sql`](supabase/policies.sql); run that file in the Supabase SQL editor.

### Security

- Row-level security limits teachers to their own courses and exams, and to the results of those exams. Students can only read the courses they're in.
- Students have no database access to exams and results. The server reads for them and leaves out the correct answers and the proctoring records, and only the server can save a result.
- Roles are in `app_metadata`. Users can edit their own `user_metadata`, so a role there could be faked.
- Listing and managing accounts uses the Supabase service-role key, which is only used on the server and never reaches the browser.
- Every server action that creates, changes or deletes data checks the caller's role first: only admins can manage accounts, only teachers can manage courses, exams and results, and only students can submit an exam, once, before its deadline, for a course they're in.
- Exams are marked against the copy stored in the database, not the one sent by the browser.
- The full student list (with emails) is only sent to admins and teachers.
- The AI key is only used on the server, and only for marking a submitted exam.

<br>

## Running it locally

Requires **Node 18.18+** and a Supabase project with the tables above.

```bash
npm install
```

Create `.env.local` in the project root:

| Variable                                | What it is                                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`              | Your Supabase project URL, e.g. `https://your-project.supabase.co`                             |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`         | The Supabase publishable (anon) key                                                                 |
| `SUPABASE_SERVICE_ROLE_KEY`             | The Supabase secret (service-role) key. Secret: it is only read on the server, never share or commit it |
| `OPEN_ROUTER_API_KEY`                   | An OpenRouter API key, used to mark paragraph and coding answers                               |
| `OPEN_ROUTER_MODEL`                     | Optional. The model that marks answers. Defaults to `openrouter/free`                          |

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
OPEN_ROUTER_API_KEY=your-openrouter-key
```

Then:

```bash
npm run dev      # http://localhost:3000 (Turbopack)
```

Turn off **Allow new users to sign up** in Supabase (Authentication, Sign In / Providers): admins create the accounts.

Create the first admin user in the Supabase dashboard, then give it the role in the SQL editor:

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'
where email = 'you@example.com';
```

That admin can then create teachers and students from the app.

### Other commands

```bash
npm run build    # production build (also type-checks)
npm start        # serve the production build
```

There are no automated tests.
