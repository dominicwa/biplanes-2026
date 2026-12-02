// console.h: interface for the console class.
//
//////////////////////////////////////////////////////////////////////

#if !defined(AFX_CONSOLE_H__4957F6AE_BB65_43AD_A71E_000FDD883523__INCLUDED_)
#define AFX_CONSOLE_H__4957F6AE_BB65_43AD_A71E_000FDD883523__INCLUDED_

#if _MSC_VER > 1000
#pragma once
#endif // _MSC_VER > 1000

#include "box.h"
#include "txt.h"

class console  
{

public:

	console(SDL_Surface *surface, char *text_map, int l_horiz, int l_vert);
	virtual ~console();

	void AddOutputText(char *text);
	void AddInputText(char *text);

	void Draw(int screen_w, int screen_h);
	void Clear();

protected:

private:

	SDL_Surface	*draw_surface;

	box			*output_box;
	box			*input_box;

	txt			*output_text;
	txt			*input_text;

};

#endif // !defined(AFX_CONSOLE_H__4957F6AE_BB65_43AD_A71E_000FDD883523__INCLUDED_)
