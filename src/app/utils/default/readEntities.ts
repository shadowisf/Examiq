import "server-only";
import { cache } from "react";
import { createClient } from "../supabase/server";
import { createServiceClient } from "../supabase/service";
import { withoutAnswers } from "./examItems";

// Cached for the length of one request, so a page that needs the user in
// several places asks Supabase once.
export const readCurrentUser = cache(async function readCurrentUser() {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase.auth.getUser();

    if (error) {
      return { currentUser: null };
    }

    return { currentUser: data };
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { currentUserError: { message: errorMessage } };
  }
});

// Students have no database access to exams and results at all (see
// supabase/policies.sql). The server reads for them and leaves out what they
// shouldn't see.
async function readViewer() {
  const { currentUser } = await readCurrentUser();
  const user = currentUser?.user;

  return { id: user?.id, role: user?.app_metadata?.role };
}

async function readUsersWithRole(role: string) {
  const supabase = createServiceClient();
  const users: any[] = [];
  const perPage = 1000;

  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error) {
      throw new Error(error.message);
    }

    users.push(...data.users);

    if (data.users.length < perPage) {
      break;
    }
  }

  // only what the pages need, not phone numbers, sign-in times and the like
  return users
    .filter((user) => user.app_metadata?.role === role)
    .map((user) => ({
      id: user.id,
      email: user.email,
      created_at: user.created_at,
      app_metadata: { role },
      user_metadata: { display_name: user.user_metadata?.display_name ?? "" },
    }));
}

export async function readAllTeachers() {
  try {
    return { teachers: await readUsersWithRole("teacher") };
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { teachersError: { message: errorMessage } };
  }
}

export async function readAllStudents() {
  try {
    return { students: await readUsersWithRole("student") };
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { studentsError: { message: errorMessage } };
  }
}

export async function readAllCourses() {
  try {
    const supabase = await createClient();
    const viewer = await readViewer();

    const { data, error: coursesError } = await supabase
      .from("course")
      .select("*");

    if (coursesError) {
      throw new Error(coursesError.message);
    }

    const courses =
      viewer.role === "student"
        ? data.filter((course) => course.students?.id?.includes(viewer.id))
        : data;

    return {
      courses,
    };
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { coursesError: { message: errorMessage } };
  }
}

export async function readAllExams() {
  try {
    const viewer = await readViewer();

    if (viewer.role === "student") {
      const { courses, coursesError } = await readAllCourses();

      if (coursesError) {
        throw new Error(coursesError.message);
      }

      const { data, error } = await createServiceClient()
        .from("exam")
        .select("*")
        .in(
          "course_id",
          courses.map((course) => course.id)
        );

      if (error) {
        throw new Error(error.message);
      }

      return { exams: data.map(withoutAnswers) };
    }

    const supabase = await createClient();

    const { data: exams, error: examsError } = await supabase
      .from("exam")
      .select("*");

    if (examsError) {
      throw new Error(examsError.message);
    }

    return {
      exams,
    };
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { examsError: { message: errorMessage } };
  }
}

export async function readSingleExam(id: string) {
  try {
    const viewer = await readViewer();

    if (viewer.role === "student") {
      const { exams, examsError } = await readAllExams();
      const exam = exams?.find((exam) => exam.id === id);

      if (examsError || !exam) {
        throw new Error(examsError?.message ?? "exam not found");
      }

      return { exam };
    }

    const supabase = await createClient();

    const { data: exam, error: examError } = await supabase
      .from("exam")
      .select("*")
      .eq("id", id)
      .single();

    if (examError) {
      throw new Error(examError.message);
    }

    return {
      exam,
    };
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { examError: { message: errorMessage } };
  }
}

// What a student may see of a result: the marks, not what was recorded while
// they took the exam.
const studentResultColumns = "id, created_at, student_id, exam_id, contents";

export async function readAllResults() {
  try {
    const viewer = await readViewer();

    if (viewer.role === "student") {
      const { data, error } = await createServiceClient()
        .from("result")
        .select(studentResultColumns)
        .eq("student_id", viewer.id);

      if (error) {
        throw new Error(error.message);
      }

      return { results: data as any[] };
    }

    const supabase = await createClient();

    const { data: results, error: resultsError } = await supabase
      .from("result")
      .select("*");

    if (resultsError) {
      throw new Error(resultsError.message);
    }

    return {
      results: results as any[],
    };
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { resultsError: { message: errorMessage } };
  }
}

export async function readSingleResult(id: string) {
  const { results, resultsError } = await readAllResults();
  const result = results?.find((result) => result.id === id);

  if (!result) {
    return {
      resultError: { message: resultsError?.message ?? "result not found" },
    };
  }

  return { result };
}
