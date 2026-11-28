import { useState } from "react";
import { useQuery } from "react-query";
import { validatePassword } from "#/api/queries/users";
import { FormField } from "#/components/FormField/FormField";
import { useDebouncedValue } from "#/hooks/debounce";
import { generateConnectionSessionId } from "#/utils/random";

type PasswordFieldProps = React.ComponentProps<typeof FormField>;

/**
 * A password field component that validates the password against the API with
 * debounced calls. It uses a debounced value to minimize the number of API
 * calls and displays validation errors.
 */
export const PasswordField: React.FC<PasswordFieldProps> = ({
	field,
	...props
}) => {
	const [cacheSalt] = useState(() => generateConnectionSessionId());
	const value = field.value === undefined ? "" : String(field.value);
	const debouncedValue = useDebouncedValue(value, 500);
	const validatePasswordQuery = useQuery(
		validatePassword(cacheSalt, debouncedValue),
	);
	const invalidPassword = validatePasswordQuery.data?.valid === false;
	const helperText = invalidPassword
		? (validatePasswordQuery.data?.details ?? field.helperText)
		: field.helperText;
	const mergedField = {
		...field,
		error: field.error || invalidPassword,
		helperText,
	};

	return (
		<FormField {...props} type={props.type ?? "password"} field={mergedField} />
	);
};
