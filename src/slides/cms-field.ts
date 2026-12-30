// The content editor's field types (widgets) slide modules may use, typed so a field cannot be
// misspelled. Labels and hints are shown to GWEP editors, so write them in
// plain language.

interface CmsFieldBase {
  /** Must match the field name in the slide's schema. */
  readonly name: string;
  readonly label: string;
  /** Help text shown under the field. */
  readonly hint?: string;
  readonly required?: boolean;
  /** Shown but not editable in the editor (#92). */
  readonly readonly?: boolean;
}

/**
 * A choice in a select field: the label staff see and the value saved. A
 * `null` value is the choice that leaves the field out of the file, for an
 * optional field.
 */
export interface SelectOption {
  readonly label: string;
  readonly value: number | null;
}

export type CmsField =
  | (CmsFieldBase & {
      readonly widget: "string" | "text";
      readonly pattern?: readonly [regex: string, message: string];
    })
  | (CmsFieldBase & { readonly widget: "boolean" | "image" | "file" })
  | (CmsFieldBase & {
      readonly widget: "number";
      readonly value_type?: "int" | "float";
      readonly min?: number;
      readonly max?: number;
    })
  | (CmsFieldBase & {
      readonly widget: "select";
      readonly options: readonly string[] | readonly SelectOption[];
    })
  | (CmsFieldBase & {
      readonly widget: "object";
      readonly fields: readonly CmsField[];
    })
  | (CmsFieldBase & {
      readonly widget: "list";
      readonly fields: readonly CmsField[];
      /** Fewest and most items the editor allows; match the schema's limits. */
      readonly min?: number;
      readonly max?: number;
    });

/**
 * CMS fields for an image, matching imageSchema in src/content/schema.ts.
 * Staff give only the picture and its description: the build reads the
 * picture's size and makes smaller copies for phones (#45).
 */
export function imageFields(
  name: string,
  label: string,
  hint?: string,
  /**
   * False where a picture must always be described, for example when it is
   * a button: the editor then has no Decorative box and requires the
   * description, as the slide's schema does.
   */
  { decorative = true }: { readonly decorative?: boolean } = {},
): CmsField {
  const picture: CmsField = {
    name: "src",
    label: "Picture",
    widget: "image",
    hint: "Upload a photo (JPEG, PNG, WebP or an iPhone photo). The editor makes it ready for the web, and the site makes smaller copies for phones and tablets.",
  };
  const description: CmsField = decorative
    ? {
        name: "alt",
        label: "Picture description",
        widget: "string",
        required: false,
        hint: "Describe the picture for someone who cannot see it. Leave empty only if the picture is decorative.",
      }
    : {
        name: "alt",
        label: "Picture description",
        widget: "string",
        hint: "Describe the picture for someone who cannot see it.",
      };
  return {
    name,
    label,
    widget: "object",
    ...(hint === undefined ? {} : { hint }),
    fields: decorative
      ? [
          picture,
          description,
          {
            name: "decorative",
            label: "Decorative picture",
            widget: "boolean",
            required: false,
            hint: "Tick only if the picture adds nothing to the meaning of the slide.",
          },
        ]
      : [picture, description],
  };
}

/** CMS fields for a sound clip, matching audioSchema in src/content/schema.ts. */
export function audioFields(
  name: string,
  label: string,
  hint?: string,
): CmsField {
  return {
    name,
    label,
    widget: "object",
    ...(hint === undefined ? {} : { hint }),
    fields: [
      {
        name: "src",
        label: "Sound file",
        widget: "file",
        hint: "An MP3, M4A or OGG recording, up to 5 MB and 1 minute. Upload it as it is: the site makes every sound the same loudness.",
      },
      {
        name: "description",
        label: "Sound description",
        widget: "string",
        hint: "Say in words what the sound is, for people who cannot hear it.",
      },
    ],
  };
}
