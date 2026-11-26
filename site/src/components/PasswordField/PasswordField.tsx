import { useState } from "react";
import { keepPreviousData, useQuery } from "react-query";
import { API } from "#/api/api";
import { FormField } from "#/components/FormField/FormField";
import { useDebouncedValue } from "#/hooks/debounce";
import { generateConnectionSessionId } from "#/utils/random";

type PasswordFieldProps = React.ComponentProps<typeof FormField>;

const hashPasswordCacheKey = (salt: string, password: string): string => {
	const input = `${salt}:${password}`;
	let hash = 0x811c9dc5;
	for (let i = 0; i < input.length; i++) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return `${salt}-${(hash >>> 0).toString(16)}-${password.length.toString(16)}`;
};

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
	const queryDigest =
		debouncedValue.length > 0
			? hashPasswordCacheKey(cacheSalt, debouncedValue)
			: `${cacheSalt}-empty`;
	const validatePasswordQuery = useQuery({
		queryKey: ["validatePassword", queryDigest],
		queryFn: () => API.validateUserPassword(debouncedValue),
		placeholderData: keepPreviousData,
		enabled: debouncedValue.length > 0,
		gcTime: 0,
	});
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
