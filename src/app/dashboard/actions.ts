"use server";

import { createClient } from "../utils/supabase/server";
import { revalidatePath } from "next/cache";
import { createServiceClient } from "../utils/supabase/service";
import { isDemoAccount } from "../utils/default/demoAccounts";
import { readCurrentUser } from "../utils/default/readEntities";
import { generateID } from "../utils/default/generateID";
import { formatDateTimeToUTC } from "../utils/default/formatDateTimeUTC";
import { requireRole } from "../utils/default/requireRole";

// ADMIN
const managedRoles = ["student", "teacher"];

// Admins manage students and teachers. Admin accounts and the demo accounts
// can only be changed in the Supabase dashboard.
async function requireManagedAccount(id: string) {
  const { data, error } = await createServiceClient().auth.admin.getUserById(
    id
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!managedRoles.includes(data.user.app_metadata?.role)) {
    throw new Error("this account can't be changed here");
  }

  if (isDemoAccount(data.user.email)) {
    throw new Error("demo accounts can't be changed");
  }
}

function readAccountForm(formData: FormData) {
  const role = formData.get("role")?.toString() ?? "";
  const name = formData.get("name")?.toString().trim() ?? "";
  const email = formData.get("email")?.toString().trim() ?? "";

  if (!managedRoles.includes(role)) {
    throw new Error("choose student or teacher");
  }

  if (!name || !email) {
    throw new Error("name and email are required");
  }

  return { role, name, email };
}

export async function createAccount(formData: FormData) {
  try {
    await requireRole("admin");

    const supabase = createServiceClient();

    const { role, name, email } = readAccountForm(formData);
    const password = formData.get("password") as string;

    const { error } = await supabase.auth.admin.createUser({
      email: email,
      password: password,
      user_metadata: { display_name: name },
      // users can edit their own user_metadata, so the role must not go there
      app_metadata: { role },
      email_confirm: true,
    });

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function updateAccount(formData: FormData, user: any) {
  try {
    await requireRole("admin");

    const supabase = createServiceClient();

    await requireManagedAccount(user.id);

    const { role, name, email } = readAccountForm(formData);

    const { error } = await supabase.auth.admin.updateUserById(user.id, {
      email: email,
      user_metadata: { display_name: name },
      // users can edit their own user_metadata, so the role must not go there
      app_metadata: { role },
      email_confirm: true,
    });

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function deleteAccount(user: any) {
  try {
    await requireRole("admin");

    const supabase = createServiceClient();

    await requireManagedAccount(user.id);

    const { error } = await supabase.auth.admin.deleteUser(user.id);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function deleteStudentFromCourse(user: any) {
  try {
    await requireRole("admin");
    await requireManagedAccount(user.id);

    const supabase = await createClient();

    const { data, error } = await supabase
      .from("course")
      .select("id, students")
      .filter("students->id", "cs", `["${user.id}"]`);

    if (error) {
      throw new Error(error.message);
    }

    for (const course of data) {
      const updatedStudents = {
        id: course.students.id.filter((id: string) => id !== user.id),
      };

      const { error } = await supabase
        .from("course")
        .update({ students: updatedStudents })
        .eq("id", course.id);

      if (error) {
        throw new Error(error.message);
      }
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

// TEACHER
export async function createCourse(
  formData: FormData,
  selectedStudents: string[]
) {
  try {
    await requireRole("teacher");

    const supabase = await createClient();

    const { currentUser, currentUserError } = await readCurrentUser();

    const { error: tableError } = await supabase
      .from("course")
      .insert([
        {
          id: generateID("C"),
          name: formData.get("course name") as string,
          description: formData.get("course description") as string,
          author: currentUser?.user.id,
          students: { id: selectedStudents },
        },
      ])
      .select();

    if (currentUserError) {
      throw new Error(currentUserError.message);
    }

    if (tableError) {
      throw new Error(tableError.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function updateCourse(
  formData: FormData,
  course: any,
  selectedStudents: string[]
) {
  try {
    await requireRole("teacher");

    const supabase = await createClient();

    const { error } = await supabase
      .from("course")
      .update({
        name: formData.get("course name") as string,
        description: formData.get("course description") as string,
        students: { id: selectedStudents },
      })
      .eq("id", course.id);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/course", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function deleteCourse(course: any) {
  try {
    await requireRole("teacher");

    const supabase = await createClient();

    const { error } = await supabase
      .from("course")
      .delete()
      .eq("id", course.id);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function createExam(formData: FormData, examItems: any[]) {
  try {
    await requireRole("teacher");

    const supabase = await createClient();

    const { currentUser, currentUserError } = await readCurrentUser();

    const { error: tableError } = await supabase.from("exam").insert([
      {
        id: generateID("E"),
        course_id: formData.get("exam course"),
        name: formData.get("exam name"),
        deadline: formatDateTimeToUTC(formData.get("exam deadline") as string),
        author: currentUser?.user.id,
        items: examItems,
      },
    ]);

    if (currentUserError) {
      throw new Error(currentUserError.message);
    }

    if (tableError) {
      throw new Error(tableError.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function updateExam(
  formData: FormData,
  exam: any,
  examItems: any[]
) {
  try {
    await requireRole("teacher");

    const supabase = await createClient();

    const { error } = await supabase
      .from("exam")
      .update({
        course_id: formData.get("exam course"),
        name: formData.get("exam name"),
        deadline: formatDateTimeToUTC(formData.get("exam deadline") as string),
        items: examItems,
      })
      .eq("id", exam.id);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/exam", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function deleteExam(exam: any) {
  try {
    await requireRole("teacher");

    const supabase = await createClient();

    const { error } = await supabase.from("exam").delete().eq("id", exam.id);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function updateResult(updatedResult: any) {
  try {
    await requireRole("teacher");

    const supabase = await createClient();

    const { error } = await supabase
      .from("result")
      .update({
        contents: updatedResult.contents,
      })
      .eq("id", updatedResult.id);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;
    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}

export async function deleteResult(result: any) {
  try {
    await requireRole("teacher");

    const supabase = await createClient();

    const { error } = await supabase
      .from("result")
      .delete()
      .eq("id", result.id);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/dashboard", "layout");
  } catch (e) {
    const errorMessage = (e as Error).message;

    console.error(errorMessage);
    return { error: { message: errorMessage } };
  }
}
