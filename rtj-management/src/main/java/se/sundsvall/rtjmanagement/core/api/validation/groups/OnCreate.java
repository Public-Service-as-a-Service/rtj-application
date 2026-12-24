package se.sundsvall.rtjmanagement.core.api.validation.groups;

import jakarta.validation.groups.Default;

/**
 * Interface for validation when creating a new resource. Extends {@link Default} so that constraints
 * without an explicit group (path variables, max lengths, formats) are validated as well.
 */
public interface OnCreate extends Default {
}
